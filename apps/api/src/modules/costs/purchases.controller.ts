import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  lineCents,
  MAX_ORDER_CENTS,
  orderCents,
  type Page,
  type PurchaseDetail,
  type PurchaseInput,
  purchaseInput,
  type PurchasePatch,
  purchasePatch,
  type PurchaseQuery,
  purchaseQuery,
  type PurchaseView,
  type ReceiptInput,
  receiptInput,
} from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import {
  purchaseDetail,
  purchaseDetailInclude,
  purchaseInclude,
  purchaseView,
  toDate,
} from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { fingerprint, keyReused } from '../sales/orders.js';
import { lockItems, reprice, reverse } from '../stock/ledger.js';
import {
  buildLines,
  itemsOf,
  lockPurchase,
  mustBe,
  pickSupplier,
  readPurchase,
  receive,
} from './purchases.js';

type Tx = Prisma.TransactionClient;
type Locked = Awaited<ReturnType<typeof lockPurchase>>;

@Controller('purchases')
@Allow('costs.manage')
export class PurchasesController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(purchaseQuery)) query: PurchaseQuery,
  ): Promise<Page<PurchaseView>> {
    const { page, pageSize, q, status, supplierId, from, to, sort } = query;
    const where: Prisma.PurchaseWhereInput = {
      organizationId,
      ...(status && { status }),
      ...(supplierId && { supplierId }),
      ...((from || to) && {
        date: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
      }),
      ...(q && {
        OR: [
          { reference: { contains: q } },
          { supplier: { name: { contains: q } } },
          { notes: { contains: q } },
          { lines: { some: { description: { contains: q } } } },
        ],
      }),
    };
    const dir = sort.startsWith('-') ? 'desc' : 'asc';
    const [rows, total] = await this.db.$transaction([
      this.db.purchase.findMany({
        where,
        include: purchaseInclude,
        orderBy: [
          sort.endsWith('total') ? { totalCents: dir } : { date: dir },
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.purchase.count({ where }),
    ]);
    return { items: rows.map(purchaseView), total, page, pageSize };
  }

  @Get(':id')
  async read(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PurchaseDetail> {
    const row = await this.db.purchase.findFirst({
      where: { id, organizationId },
      include: purchaseDetailInclude,
    });
    return purchaseDetail(mustExist(row));
  }

  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(purchaseInput)) input: PurchaseInput,
  ): Promise<PurchaseDetail> {
    const { organizationId, userId } = who;
    const requestHash = fingerprint(input);
    const row = await this.audit.run(who, 'purchase.create', null, async (tx) => {
      // Con el proveedor bloqueado, un reintento espera a que acabe el primero.
      await pickSupplier(tx, organizationId, input.supplierId);
      const same = await tx.purchase.findFirst({ where: { organizationId, idempotencyKey: input.key } });
      if (same) {
        if (same.requestHash !== requestHash) throw keyReused();
        return readPurchase(tx, same.id);
      }
      const items = await lockItems(
        tx,
        organizationId,
        input.lines.flatMap((l) => l.itemId ?? []),
      );
      const { id } = await tx.purchase.create({
        data: {
          ...this.columns(input),
          organizationId,
          idempotencyKey: input.key,
          requestHash,
          createdById: userId,
          lines: { create: buildLines(items, input.lines) },
        },
      });
      if (input.receive) await receive(tx, who, await lockPurchase(tx, who, id), items, new Date(input.date));
      return readPurchase(tx, id);
    });
    return purchaseDetail(row);
  }

  /** Mientras no se ha recibido se puede cambiar todo. */
  @Put(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(purchaseInput)) input: PurchaseInput,
  ): Promise<PurchaseDetail> {
    return this.change(who, id, 'purchase.update', async (tx, before) => {
      mustBe(before, 'pending');
      await pickSupplier(tx, who.organizationId, input.supplierId, before.supplierId);
      const wanted = input.lines.flatMap((l) => l.itemId ?? []);
      const items = await lockItems(tx, who.organizationId, wanted);
      const lines = buildLines(items, input.lines, itemsOf(before.lines));
      await tx.purchaseLine.deleteMany({ where: { purchaseId: id } });
      await tx.purchase.update({ where: { id }, data: { ...this.columns(input), lines: { create: lines } } });
      if (input.receive) await receive(tx, who, await lockPurchase(tx, who, id), items, new Date(input.date));
    });
  }

  /** Datos y precios de una compra recibida, por si la factura llega después o no coincide. */
  @Patch(':id')
  patch(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(purchasePatch)) input: PurchasePatch,
  ): Promise<PurchaseDetail> {
    const { supplierId, date, reference, notes } = input;
    return this.change(who, id, 'purchase.update', async (tx, before) => {
      mustBe(before, 'received');
      await pickSupplier(tx, who.organizationId, supplierId, before.supplierId);
      await lockItems(tx, who.organizationId, itemsOf(before.lines));
      const prices = new Map<string, number>();
      for (const [index, { lineId, unitPrice }] of input.lines.entries()) {
        const line = before.lines.find((l) => l.id === lineId);
        if (!line) throw fieldError(`lines.${index}.unitPrice`, 'Esta línea no es de esta compra');
        if (line.unitPrice.equals(unitPrice)) continue;
        prices.set(lineId, lineCents(line.quantity.toNumber(), unitPrice));
        await tx.purchaseLine.update({
          where: { id: lineId },
          data: { unitPrice, totalCents: prices.get(lineId)! },
        });
        if (line.movementId) await reprice(tx, line.movementId, unitPrice);
      }
      const totalCents = before.lines.reduce((sum, l) => sum + (prices.get(l.id) ?? l.totalCents), 0);
      if (totalCents > MAX_ORDER_CENTS) throw fieldError('lines', 'El importe es demasiado grande');
      await tx.purchase.update({
        where: { id },
        data: { supplierId, date: new Date(date), reference, notes, totalCents },
      });
    });
  }

  @Post(':id/receive')
  @HttpCode(200)
  receive(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(receiptInput)) input: ReceiptInput,
  ): Promise<PurchaseDetail> {
    return this.change(who, id, 'purchase.receive', async (tx, before) => {
      mustBe(before, 'pending');
      const items = await lockItems(tx, who.organizationId, itemsOf(before.lines));
      for (const { lineId, lotCode, expiresAt } of input.lines) {
        const line = before.lines.find((l) => l.id === lineId);
        if (!line) throw fieldError('lines', 'Esta línea no es de esta compra');
        Object.assign(line, { lotCode, expiresAt: toDate(expiresAt) });
        await tx.purchaseLine.update({
          where: { id: lineId },
          data: { lotCode, expiresAt: toDate(expiresAt) },
        });
      }
      await receive(tx, who, before, items, new Date(input.date));
    });
  }

  /** Lo recibido sale del almacén y la compra se puede volver a cambiar. */
  @Post(':id/undo-receipt')
  @HttpCode(200)
  undoReceipt(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<PurchaseDetail> {
    return this.change(who, id, 'purchase.undo_receipt', async (tx, before) => {
      mustBe(before, 'received');
      await lockItems(tx, who.organizationId, itemsOf(before.lines));
      const moves = await tx.stockMovement.findMany({
        where: { id: { in: before.lines.flatMap((l) => l.movementId ?? []) } },
        include: { item: true },
      });
      for (const row of moves) await reverse(tx, who, row);
      await tx.purchaseLine.updateMany({ where: { purchaseId: id }, data: { movementId: null } });
      await tx.purchase.update({ where: { id }, data: { status: 'pending', receivedAt: null } });
    });
  }

  /** Sin recibir. Si se recibió y se deshizo, los dos movimientos se quedan en el historial del artículo. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'purchase.delete', id, async (tx) => {
      mustBe(await lockPurchase(tx, who, id), 'pending');
      await tx.stockMovement.updateMany({ where: { purchaseId: id }, data: { purchaseId: null } });
      await tx.purchaseLine.deleteMany({ where: { purchaseId: id } });
      await tx.purchase.delete({ where: { id } });
    });
  }

  private columns(input: PurchaseInput) {
    return {
      supplierId: input.supplierId,
      date: new Date(input.date),
      reference: input.reference,
      notes: input.notes,
      totalCents: orderCents(input.lines),
    };
  }

  /** Bloquea la compra, aplica el cambio y la devuelve como queda. */
  private async change(
    who: Identity,
    id: string,
    action: string,
    apply: (tx: Tx, before: Locked) => Promise<void>,
  ): Promise<PurchaseDetail> {
    const row = await this.audit.run(who, action, id, async (tx) => {
      await apply(tx, await lockPurchase(tx, who, id));
      return readPurchase(tx, id);
    });
    return purchaseDetail(row);
  }
}
