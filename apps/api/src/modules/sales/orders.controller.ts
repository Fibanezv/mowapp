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
  type DeliveryInput,
  deliveryInput,
  lineCents,
  type OrderDetail,
  type OrderInput,
  orderInput,
  orderCents,
  type OrderFigures,
  type OrderPatch,
  orderPatch,
  type OrderQuery,
  orderQuery,
  type OrderView,
  type Page,
  type PaymentInput,
  paymentInput,
  type RangeQuery,
  rangeQuery,
  type ReturnInput,
  returnInput,
} from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import {
  isoDate,
  live,
  orderDetail,
  orderDetailInclude,
  orderInclude,
  orderView,
  toDate,
} from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { Prisma } from '../../generated/prisma/client.js';
import { amount, lockItems, move, reverse, today } from '../stock/ledger.js';
import {
  buildLines,
  fingerprint,
  keyReused,
  lockOrder,
  mustBe,
  mustBeActive,
  nextNumber,
  pickCustomer,
  readOrder,
  refuse,
  releaseLines,
  reserveLines,
  SOLD,
  stockLines,
  usablePlots,
} from './orders.js';

type Tx = Prisma.TransactionClient;
type Locked = Awaited<ReturnType<typeof lockOrder>>;

const euros = (cents: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(
    cents / 100,
  );
const itemsOf = (lines: { inventoryItemId?: string | null }[]) =>
  lines.flatMap((l) => l.inventoryItemId ?? []);

const plotsOf = (lines: { plotId: string | null }[]) => lines.flatMap((l) => l.plotId ?? []);

@Controller('orders')
export class OrdersController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Allow('sales.view')
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(orderQuery)) query: OrderQuery,
  ): Promise<Page<OrderView>> {
    const { page, pageSize, q, status, customerId, payment, from, to, sort } = query;
    const number = q && /^\d{1,9}$/.test(q) ? Number(q) : null;
    const where: Prisma.SalesOrderWhereInput = {
      organizationId,
      ...(customerId && { customerId }),
      ...((from || to) && {
        date: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
      }),
      AND: [
        status ? { status } : {},
        payment ? { status: { in: SOLD }, totalCents: { gt: this.db.salesOrder.fields.paidCents } } : {},
        payment === 'overdue' ? { dueAt: { lt: today() } } : {},
      ],
      ...(q && {
        OR: [
          ...(number === null ? [] : [{ number }]),
          { customer: { name: { contains: q } } },
          { notes: { contains: q } },
          { lines: { some: { description: { contains: q } } } },
        ],
      }),
    };
    const dir = sort.startsWith('-') ? 'desc' : 'asc';
    const field = sort.replace('-', '');
    const order: Prisma.SalesOrderOrderByWithRelationInput =
      field === 'due'
        ? { dueAt: { sort: dir, nulls: 'last' } }
        : field === 'total'
          ? { totalCents: dir }
          : { date: dir };
    const [rows, total] = await this.db.$transaction([
      this.db.salesOrder.findMany({
        where,
        include: orderInclude,
        orderBy: [order, { number: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.salesOrder.count({ where }),
    ]);
    return { items: rows.map(orderView), total, page, pageSize };
  }

  /** Lo vendido por mes, a quién y qué. Cada pantalla suma lo que enseña. */
  @Allow('sales.view')
  @Get('figures')
  async figures(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(rangeQuery)) { from, to }: RangeQuery,
  ): Promise<OrderFigures> {
    const rows = await this.db.salesOrder.findMany({
      where: { organizationId, status: { in: SOLD }, date: { gte: new Date(from), lte: new Date(to) } },
      select: {
        date: true,
        customerId: true,
        customer: { select: { name: true } },
        totalCents: true,
        paidCents: true,
        lines: {
          select: {
            description: true,
            unit: true,
            quantity: true,
            totalCents: true,
            inventoryItemId: true,
            item: { select: { name: true } },
            returns: {
              where: { return: { cancelledAt: null } },
              select: { quantity: true, amountCents: true },
            },
          },
        },
      },
      orderBy: [{ date: 'asc' }, { number: 'asc' }],
    });
    const orders = new Map<string, OrderFigures['orders'][number]>();
    const products = new Map<string, OrderFigures['products'][number]>();
    for (const o of rows) {
      const month = isoDate(o.date)!.slice(0, 7);
      const { customerId } = o;
      const key = `${month} ${customerId}`;
      const sum = orders.get(key) ?? {
        month,
        customerId,
        customer: o.customer.name,
        orders: 0,
        paidCents: 0,
        pendingCents: 0,
      };
      // Si se ha cobrado de más, lo que sobra no es venta.
      const paid = Math.min(o.paidCents, o.totalCents);
      sum.orders++;
      sum.paidCents += paid;
      sum.pendingCents += o.totalCents - paid;
      orders.set(key, sum);
      for (const l of o.lines) {
        const name = l.item?.name ?? l.description;
        const own = `${key} ${l.inventoryItemId ?? name} ${l.unit}`;
        const product = products.get(own) ?? {
          month,
          customerId,
          itemId: l.inventoryItemId,
          name,
          unit: l.unit,
          quantity: 0,
          cents: 0,
        };
        const back = l.returns.reduce((s, r) => s + r.quantity.toNumber(), 0);
        product.quantity = +(product.quantity + l.quantity.toNumber() - back).toFixed(3);
        product.cents += l.totalCents - l.returns.reduce((s, r) => s + r.amountCents, 0);
        products.set(own, product);
      }
    }
    return { orders: [...orders.values()], products: [...products.values()] };
  }

  @Allow('sales.view')
  @Get(':id')
  async read(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<OrderDetail> {
    const row = await this.db.salesOrder.findFirst({
      where: { id, organizationId },
      include: orderDetailInclude,
    });
    return orderDetail(mustExist(row));
  }

  @Allow('sales.manage')
  @Post()
  async create(@Who() who: Identity, @Body(new ZodPipe(orderInput)) input: OrderInput): Promise<OrderDetail> {
    const { organizationId, userId } = who;
    const requestHash = fingerprint(input);
    const row = await this.audit.run(who, 'order.create', null, async (tx) => {
      const number = await nextNumber(tx, organizationId);
      const same = await tx.salesOrder.findFirst({ where: { organizationId, idempotencyKey: input.key } });
      if (same) {
        if (same.requestHash !== requestHash) throw keyReused();
        // El reintento no gasta número.
        await tx.orderCounter.update({ where: { organizationId }, data: { lastNumber: number - 1 } });
        return readOrder(tx, same.id);
      }
      await pickCustomer(tx, organizationId, input.customerId);
      const items = await lockItems(
        tx,
        organizationId,
        input.lines.flatMap((l) => l.itemId ?? []),
      );
      const lines = await buildLines(tx, organizationId, items, input.lines);
      const { id } = await tx.salesOrder.create({
        data: {
          ...this.columns(input),
          organizationId,
          number,
          idempotencyKey: input.key,
          requestHash,
          createdById: userId,
          status: input.confirm ? 'confirmed' : 'draft',
          lines: { create: lines },
        },
      });
      if (input.confirm) await reserveLines(tx, items, lines);
      return readOrder(tx, id);
    });
    return orderDetail(row);
  }

  /** Borradores y confirmados. Al cambiar uno confirmado se ajusta su reserva. */
  @Allow('sales.manage')
  @Put(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(orderInput)) input: OrderInput,
  ): Promise<OrderDetail> {
    return this.change(who, id, 'order.update', async (tx, before) => {
      mustBe(before, 'draft', 'confirmed');
      await pickCustomer(tx, who.organizationId, input.customerId, before.customerId);
      const current = itemsOf(before.lines);
      const items = await lockItems(tx, who.organizationId, [
        ...current,
        ...input.lines.flatMap((l) => l.itemId ?? []),
      ]);
      const lines = await buildLines(tx, who.organizationId, items, input.lines, {
        items: current,
        plots: plotsOf(before.lines),
      });
      if (before.status === 'confirmed') await releaseLines(tx, before.lines);
      await tx.orderLine.deleteMany({ where: { orderId: id } });
      const confirmed = before.status === 'confirmed' || input.confirm;
      if (confirmed) await reserveLines(tx, items, lines);
      await tx.salesOrder.update({
        where: { id },
        data: {
          ...this.columns(input),
          status: confirmed ? 'confirmed' : 'draft',
          lines: { create: lines },
        },
      });
    });
  }

  /** Vencimiento, notas y parcela de lo vendido sin lote, en cualquier estado menos anulado. */
  @Allow('sales.manage')
  @Patch(':id')
  patch(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(orderPatch)) { dueAt, notes, plots }: OrderPatch,
  ): Promise<OrderDetail> {
    return this.change(who, id, 'order.update', async (tx, before) => {
      mustBe(before, 'draft', 'confirmed', 'delivered');
      if (dueAt && dueAt < isoDate(before.date)!)
        throw fieldError('dueAt', 'No puede ser anterior al pedido');
      const usable = await usablePlots(tx, who.organizationId, plots, plotsOf(before.lines));
      for (const [i, { lineId, plotId }] of plots.entries()) {
        const line = before.lines.find((l) => l.id === lineId && !l.lotId);
        if (!line || (plotId && !usable.has(plotId)))
          throw fieldError(`plots.${i}.plotId`, 'Elige una parcela de la lista');
        await tx.orderLine.update({ where: { id: lineId }, data: { plotId } });
      }
      await tx.salesOrder.update({ where: { id }, data: { dueAt: toDate(dueAt), notes } });
    });
  }

  @Allow('sales.manage')
  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<OrderDetail> {
    return this.change(who, id, 'order.confirm', async (tx, before) => {
      mustBe(before, 'draft');
      const items = await lockItems(tx, who.organizationId, itemsOf(before.lines));
      await reserveLines(tx, items, before.lines);
      await tx.salesOrder.update({ where: { id }, data: { status: 'confirmed' } });
    });
  }

  @Allow('sales.manage')
  @Post(':id/deliver')
  @HttpCode(200)
  deliver(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(deliveryInput)) input: DeliveryInput,
  ): Promise<OrderDetail> {
    const date = new Date(input.date);
    return this.change(who, id, 'order.deliver', async (tx, before) => {
      mustBe(before, 'confirmed');
      await lockItems(tx, who.organizationId, itemsOf(before.lines));
      await releaseLines(tx, before.lines);
      for (const { itemId, lotId, quantity } of stockLines(before.lines))
        await move(
          tx,
          who,
          {
            itemId,
            lotId,
            kind: 'salida',
            delta: quantity.negated(),
            reason: `Pedido ${before.number}`,
            date,
            orderId: id,
          },
          () => refuse('No hay existencias suficientes', 'sin_existencias'),
        );
      await tx.salesOrder.update({ where: { id }, data: { status: 'delivered', deliveredAt: date } });
    });
  }

  /** Para una entrega marcada por error: el producto vuelve y queda otra vez reservado. */
  @Allow('sales.manage')
  @Post(':id/undo-delivery')
  @HttpCode(200)
  undoDelivery(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<OrderDetail> {
    return this.change(who, id, 'order.undo_delivery', async (tx, before) => {
      mustBe(before, 'delivered');
      if (await tx.orderReturn.count({ where: { orderId: id, cancelledAt: null } }))
        throw refuse('Tiene devoluciones. Anúlalas antes de deshacer la entrega.');
      const items = await lockItems(tx, who.organizationId, itemsOf(before.lines));
      mustBeActive(items);
      const moves = await tx.stockMovement.findMany({
        where: { orderId: id, delta: { lt: 0 }, ...live },
        include: { item: true },
      });
      for (const row of moves) await reverse(tx, who, row);
      await reserveLines(tx, items, before.lines);
      await tx.salesOrder.update({ where: { id }, data: { status: 'confirmed', deliveredAt: null } });
    });
  }

  @Allow('sales.manage')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<OrderDetail> {
    return this.change(who, id, 'order.cancel', async (tx, before) => {
      if (before.status === 'delivered')
        throw refuse('Ya está entregado. Deshaz antes la entrega o anota una devolución.');
      mustBe(before, 'confirmed');
      if (before.paidCents)
        throw refuse(`Tiene ${euros(before.paidCents)} cobrados. Anula antes sus cobros.`);
      await lockItems(tx, who.organizationId, itemsOf(before.lines));
      await releaseLines(tx, before.lines);
      await tx.salesOrder.update({ where: { id }, data: { status: 'cancelled' } });
    });
  }

  /** Solo borradores: lo demás se anula y queda en el historial. */
  @Allow('sales.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'order.delete', id, async (tx) => {
      mustBe(await lockOrder(tx, who, id), 'draft');
      await tx.orderLine.deleteMany({ where: { orderId: id } });
      await tx.salesOrder.delete({ where: { id } });
    });
  }

  @Allow('sales.manage')
  @Post(':id/payments')
  pay(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(paymentInput)) input: PaymentInput,
  ): Promise<OrderDetail> {
    const { key, method, date, notes, refund } = input;
    const cents = Math.round(input.amount * 100);
    const amountCents = refund ? -cents : cents;
    return this.change(who, id, refund ? 'order.refund' : 'order.payment', async (tx, before) => {
      const same = await tx.paymentRecord.findFirst({ where: { orderId: id, idempotencyKey: key } });
      if (same) {
        const equal =
          same.amountCents === amountCents &&
          same.method === method &&
          isoDate(same.date) === date &&
          same.notes === notes;
        if (!equal) throw keyReused();
        return;
      }
      mustBe(before, ...SOLD);
      const pending = before.totalCents - before.paidCents;
      const limit = Math.max(0, refund ? -pending : pending);
      if (cents > limit)
        throw fieldError(
          'amount',
          limit
            ? `Solo ${refund ? 'hay que devolver' : 'faltan por cobrar'} ${euros(limit)}`
            : refund
              ? 'No hay nada que devolver'
              : 'Este pedido ya está cobrado',
        );
      await tx.paymentRecord.create({
        data: {
          organizationId: who.organizationId,
          orderId: id,
          idempotencyKey: key,
          amountCents,
          method,
          notes,
          date: new Date(date),
          createdById: who.userId,
        },
      });
      await tx.salesOrder.update({ where: { id }, data: { paidCents: { increment: amountCents } } });
    });
  }

  /** Lo devuelto vuelve a su artículo y a su lote, y se descuenta del importe del pedido. */
  @Allow('sales.manage')
  @Post(':id/returns')
  giveBack(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(returnInput)) input: ReturnInput,
  ): Promise<OrderDetail> {
    const date = new Date(input.date);
    const wanted = input.lines.flatMap((l, index) =>
      l.quantity ? [{ index, lineId: l.lineId, quantity: l.quantity }] : [],
    );
    return this.change(who, id, 'order.return', async (tx, before) => {
      const same = await tx.orderReturn.findFirst({
        where: { orderId: id, idempotencyKey: input.key },
        include: { lines: true },
      });
      if (same) {
        const list = (rows: { id: string | null; n: number }[]) =>
          rows
            .map((r) => `${r.id}:${r.n}`)
            .sort()
            .join();
        const saved = list(same.lines.map((l) => ({ id: l.orderLineId, n: l.quantity.toNumber() })));
        if (saved !== list(wanted.map((l) => ({ id: l.lineId, n: l.quantity })))) throw keyReused();
        return;
      }
      mustBe(before, 'delivered');
      const chosen = wanted.map((w) => {
        const line = before.lines.find((l) => l.id === w.lineId);
        if (!line) throw fieldError(`lines.${w.index}.quantity`, 'Esta línea no es de este pedido');
        return { ...w, line };
      });
      const items = await lockItems(tx, who.organizationId, itemsOf(chosen.map((c) => c.line)));
      mustBeActive(items);
      const { id: returnId } = await tx.orderReturn.create({
        data: {
          organizationId: who.organizationId,
          orderId: id,
          idempotencyKey: input.key,
          date,
          reason: input.reason,
          createdById: who.userId,
        },
      });
      let total = 0;
      for (const { index, line, quantity } of chosen) {
        const field = `lines.${index}.quantity`;
        const { _sum } = await tx.orderReturnLine.aggregate({
          where: { orderLineId: line.id, return: { cancelledAt: null } },
          _sum: { quantity: true, amountCents: true },
        });
        const returned = _sum.quantity ?? new Prisma.Decimal(0);
        const left = line.quantity.minus(returned);
        if (left.lessThan(quantity))
          throw fieldError(
            field,
            left.isZero()
              ? 'Ya está todo devuelto'
              : `Solo quedan ${amount(left.toNumber(), line.unit ?? '').trim()} por devolver`,
          );
        // Se calcula sobre lo acumulado: al devolverlo todo por partes no sobra ni falta un céntimo.
        const all = lineCents(returned.plus(quantity).toNumber(), line.unitPrice.toNumber());
        const amountCents = Math.max(0, all - (_sum.amountCents ?? 0));
        total += amountCents;
        const item = line.inventoryItemId ? items.get(line.inventoryItemId)! : null;
        if (item?.trackLots && !line.lotId)
          throw fieldError(field, 'Esta línea no tiene lote y no puede volver al almacén');
        const moved =
          item &&
          (await move(
            tx,
            who,
            {
              itemId: item.id,
              lotId: line.lotId,
              kind: 'entrada',
              delta: quantity,
              reason: `Devolución del pedido ${before.number}`,
              date,
              orderId: id,
            },
            () => fieldError(field, 'Revisa la cantidad'),
          ));
        await tx.orderReturnLine.create({
          data: {
            returnId,
            orderLineId: line.id,
            description: line.description,
            unit: line.unit,
            quantity,
            amountCents,
            movementId: moved?.id ?? null,
          },
        });
      }
      await tx.salesOrder.update({
        where: { id },
        data: { totalCents: { decrement: total }, returnedCents: { increment: total } },
      });
    });
  }

  private columns(input: OrderInput) {
    return {
      customerId: input.customerId,
      date: new Date(input.date),
      dueAt: toDate(input.dueAt),
      notes: input.notes,
      totalCents: orderCents(input.lines),
    };
  }

  /** Bloquea el pedido, aplica el cambio y lo devuelve como queda. */
  private async change(
    who: Identity,
    id: string,
    action: string,
    apply: (tx: Tx, before: Locked) => Promise<void>,
  ): Promise<OrderDetail> {
    const row = await this.audit.run(who, action, id, async (tx) => {
      await apply(tx, await lockOrder(tx, who, id));
      return readOrder(tx, id);
    });
    return orderDetail(row);
  }
}
