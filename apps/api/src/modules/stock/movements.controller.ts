import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  MOVEMENT_LABELS,
  type MovementInput,
  movementInput,
  type MovementQuery,
  movementQuery,
  type MovementView,
  type Page,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import { movementInclude, movementView } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { amount, entryLot, lockItems, move, onlyLeft, pickItem, pickLot, reverse } from './ledger.js';

@Controller('movements')
export class MovementsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @Who() who: Identity,
    @Query(new ZodPipe(movementQuery)) query: MovementQuery,
  ): Promise<Page<MovementView>> {
    const { page, pageSize, q, itemId, lotId, kind } = query;
    const where: Prisma.StockMovementWhereInput = {
      organizationId: who.organizationId,
      ...(itemId && { itemId }),
      ...(lotId && { lotId }),
      ...(kind && { kind }),
      ...(q && {
        OR: [
          { reason: { contains: q } },
          { item: { name: { contains: q } } },
          { lot: { code: { contains: q } } },
        ],
      }),
    };
    const [rows, total] = await this.db.$transaction([
      this.db.stockMovement.findMany({
        where,
        include: movementInclude,
        orderBy: [{ performedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.stockMovement.count({ where }),
    ]);
    return { items: rows.map(movementView(who)), total, page, pageSize };
  }

  @Allow('stock.manage')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(movementInput)) input: MovementInput,
  ): Promise<MovementView> {
    const { kind, itemId } = input;
    const quantity = input.quantity!;
    const row = await this.audit.run(who, 'stock.move', null, async (tx) => {
      const item = pickItem(await lockItems(tx, who.organizationId, [itemId]), itemId, 'itemId');
      const lotId =
        kind === 'entrada' ? await entryLot(tx, item, input) : await pickLot(tx, item, input.lotId, 'lotId');
      let delta: Prisma.Decimal | number = kind === 'salida' ? -quantity : quantity;
      if (kind === 'ajuste') {
        const now = lotId
          ? (await tx.lot.findUniqueOrThrow({ where: { id: lotId } })).quantity
          : item.quantity;
        if (now.equals(quantity))
          throw fieldError('quantity', `Ya constan ${amount(quantity, item.unit)}: no hay nada que ajustar`);
        delta = now.minus(quantity).negated();
      }
      const reason = input.reason ?? MOVEMENT_LABELS[kind];
      const { id } = await move(
        tx,
        who,
        { itemId, lotId, kind, delta, reason, date: new Date(input.date), unitCost: input.unitCost ?? null },
        (left, reserved) =>
          fieldError(
            'quantity',
            kind === 'ajuste'
              ? `Hay ${amount(reserved, item.unit)} en pedidos confirmados: no puede quedar menos`
              : onlyLeft(left, reserved, item.unit),
          ),
      );
      return tx.stockMovement.findUniqueOrThrow({ where: { id }, include: movementInclude });
    });
    return movementView(who)(row);
  }

  @Allow('stock.manage')
  @Post(':id/reverse')
  @HttpCode(200)
  async reverse(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<MovementView> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'stock.reverse', id, async (tx) => {
      const { itemId } = mustExist(await tx.stockMovement.findFirst({ where: { id, organizationId } }));
      await lockItems(tx, organizationId, [itemId]);
      // Se vuelve a leer con el artículo bloqueado: puede que otra persona lo acabe de anular.
      const before = await tx.stockMovement.findUniqueOrThrow({
        where: { id },
        include: { item: true, reversedBy: true },
      });
      const refuse = (message: string) => new ConflictException({ code: 'no_anulable', message });
      if (before.reversesId) throw refuse('Esto ya es una anulación. Anota un movimiento nuevo.');
      if (before.reversedBy) throw refuse('Este movimiento ya está anulado');
      if (before.orderId) throw refuse('Es de un pedido: se corrige desde el pedido');
      if (before.purchaseId) throw refuse('Es de una compra: se corrige desde la compra');
      if (before.sourceActivityId && before.delta.lessThan(0))
        throw refuse('Es el insumo de una labor: se corrige desde la labor');
      const created = await reverse(tx, who, before);
      return tx.stockMovement.findUniqueOrThrow({ where: { id: created.id }, include: movementInclude });
    });
    return movementView(who)(row);
  }
}
