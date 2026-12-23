import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { archivedQuery, type ItemInput, itemInput, type ItemView, sameUnit } from '@mowapp/shared';
import { Allow, Anyone, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError, nameTaken } from '../../common/errors.js';
import { itemInclude, itemView } from '../../common/mappers.js';
import { inUse, mustExist, pickCrop } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { amount, lockItems, priceOld } from './ledger.js';

type Item = Prisma.InventoryItemGetPayload<object>;

@Controller('items')
export class ItemsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @Who() who: Identity,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<ItemView[]> {
    const rows = await this.db.inventoryItem.findMany({
      where: {
        organizationId: who.organizationId,
        archivedAt: archived === 'true' ? { not: null } : null,
      },
      include: itemInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(itemView(who));
  }

  @Anyone()
  @Get(':id')
  async read(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<ItemView> {
    const { organizationId } = who;
    const row = await this.db.inventoryItem.findFirst({
      where: { id, organizationId },
      include: itemInclude,
    });
    return itemView(who)(mustExist(row));
  }

  @Allow('stock.manage')
  @Post()
  async create(@Who() who: Identity, @Body(new ZodPipe(itemInput)) input: ItemInput): Promise<ItemView> {
    const { organizationId } = who;
    const row = await this.audit
      .run(who, 'item.create', null, async (tx) => {
        if (input.cropId) await pickCrop(tx, organizationId, input.cropId);
        return tx.inventoryItem.create({ data: { ...columns(input), organizationId }, include: itemInclude });
      })
      .catch(nameTaken);
    return itemView(who)(row);
  }

  @Allow('stock.manage')
  @Patch(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(itemInput)) input: ItemInput,
  ): Promise<ItemView> {
    return this.change(who, id, 'item.update', async (tx, before) => {
      if (input.cropId) await pickCrop(tx, who.organizationId, input.cropId, before.cropId);
      const unit = !sameUnit(input.unit, before.unit);
      if ((unit || input.trackLots !== before.trackLots) && (await used(tx, id)))
        throw unit
          ? fieldError('unit', 'Ya tiene movimientos, pedidos o compras en esta unidad. Crea otro artículo.')
          : fieldError(
              'trackLots',
              'Ya tiene movimientos, pedidos o compras: no se puede cambiar si lleva lotes',
            );
      const data = columns(input);
      // El formulario enseña cuatro decimales: guardarlo sin tocar el coste no lo redondea.
      if (before.unitCost?.toDecimalPlaces(4).equals(data.unitCost ?? -1))
        return { ...data, unitCost: before.unitCost };
      if (!before.unitCost && data.unitCost !== null) await priceOld(tx, id, data.unitCost);
      return data;
    }).catch(nameTaken);
  }

  /** Solo sin existencias: archivado no sale en el panel ni en los formularios. */
  @Allow('stock.manage')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<ItemView> {
    return this.change(who, id, 'item.archive', (_, before) => {
      if (before.quantity.greaterThan(0))
        throw new ConflictException({
          code: 'con_existencias',
          message: `Todavía quedan ${amount(before.quantity.toNumber(), before.unit)}. Anota antes su salida.`,
        });
      return { archivedAt: new Date() };
    });
  }

  @Allow('stock.manage')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<ItemView> {
    return this.change(who, id, 'item.restore', () => ({ archivedAt: null }));
  }

  @Allow('stock.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'item.delete', id, async (tx) => {
      mustExist((await lockItems(tx, who.organizationId, [id])).get(id) ?? null);
      if (await used(tx, id))
        throw inUse('Este artículo ya tiene movimientos, pedidos o compras. Puedes archivarlo.');
      await tx.inventoryItem.delete({ where: { id } });
    });
  }

  private async change(
    who: Identity,
    id: string,
    action: string,
    data: (
      tx: Prisma.TransactionClient,
      before: Item,
    ) => Prisma.InventoryItemUncheckedUpdateInput | Promise<Prisma.InventoryItemUncheckedUpdateInput>,
  ) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      const before = mustExist((await lockItems(tx, who.organizationId, [id])).get(id) ?? null);
      return tx.inventoryItem.update({ where: { id }, data: await data(tx, before), include: itemInclude });
    });
    return itemView(who)(row);
  }
}

const used = async (tx: Prisma.TransactionClient, id: string) =>
  (await tx.stockMovement.count({ where: { itemId: id } })) ||
  (await tx.orderLine.count({ where: { inventoryItemId: id } })) ||
  (await tx.purchaseLine.count({ where: { inventoryItemId: id } }));

const columns = ({ min, ...data }: ItemInput) => ({ ...data, minQuantity: min ?? 0 });
