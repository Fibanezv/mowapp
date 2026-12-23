import { ConflictException, type HttpException } from '@nestjs/common';
import {
  ACTIVITY_LABELS,
  type ActivityInput,
  type EntryInput,
  type MovementKind,
  sameUnit,
} from '@mowapp/shared';
import type { Identity } from '../../common/access.js';
import { fieldError } from '../../common/errors.js';
import { isoDate, live, toDate, toNumber } from '../../common/mappers.js';
import { Prisma } from '../../generated/prisma/client.js';

/*
 * Todo cambio de existencias pasa por aquí. El saldo del artículo y el del lote son la suma de sus
 * movimientos: se cambian a la vez que se crea cada uno, con la fila del artículo bloqueada.
 * El coste del artículo es el medio de lo que hay: una entrada con precio lo recalcula y una salida se
 * lleva el que haya. Cada movimiento guarda el suyo, así que lo ya gastado no cambia de precio.
 * Lo reservado es la suma de los pedidos confirmados: sigue en el almacén, pero nadie más puede gastarlo.
 */

type Tx = Prisma.TransactionClient;
type Items = Awaited<ReturnType<typeof lockItems>>;

const format = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3, useGrouping: 'always' });
export const amount = (n: number, unit: string) => `${format.format(n)} ${unit}`;
/** Lo que se puede gastar, con aviso de lo que ya está reservado. */
export const onlyLeft = (left: number, reserved: number, unit: string) =>
  `Solo quedan ${amount(left, unit)}${reserved ? ` libres: ${amount(reserved, unit)} están en pedidos confirmados` : ''}`;
export const today = () => new Date(isoDate(new Date())!);

/** Bloquea los artículos siempre en el mismo orden, para que dos cambios a la vez no se esperen entre sí. */
export async function lockItems(tx: Tx, organizationId: string, ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  for (const id of sorted)
    await tx.$queryRaw`SELECT id FROM inventory_items WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
  const rows = await tx.inventoryItem.findMany({ where: { id: { in: sorted }, organizationId } });
  return new Map(rows.map((row) => [row.id, row]));
}

/** Artículo elegido en un formulario. Uno archivado solo vale si ya estaba puesto. */
export function pickItem(items: Items, id: string, field: string, current: string[] = []) {
  const item = items.get(id);
  if (!item || (item.archivedAt && !current.includes(id)))
    throw fieldError(field, 'Elige un artículo de la lista');
  return item;
}

/** Lote que ya existe. Los artículos sin lotes no llevan ninguno. */
export async function pickLot(
  tx: Tx,
  item: { id: string; trackLots: boolean },
  id: string | null,
  field: string,
) {
  if (!item.trackLots) return null;
  const lot = id && (await tx.lot.findFirst({ where: { id, itemId: item.id } }));
  if (!lot) throw fieldError(field, 'Elige el lote');
  return lot.id;
}

/** Lote de una entrada: el que ya tiene ese código o uno nuevo. */
export async function entryLot(
  tx: Tx,
  item: { id: string; organizationId: string; trackLots: boolean },
  { lotCode, expiresAt }: Pick<EntryInput, 'lotCode' | 'expiresAt'>,
  prefix = '',
) {
  if (!item.trackLots) return null;
  if (!lotCode) throw fieldError(`${prefix}lotCode`, 'Escribe el código del lote');
  const { id: itemId, organizationId } = item;
  const lot = await tx.lot.findFirst({ where: { itemId, code: lotCode } });
  if (!lot)
    return (
      await tx.lot.create({ data: { itemId, organizationId, code: lotCode, expiresAt: toDate(expiresAt) } })
    ).id;
  if (expiresAt && isoDate(lot.expiresAt) !== expiresAt) {
    if (lot.expiresAt && lot.quantity.greaterThan(0))
      throw fieldError(`${prefix}expiresAt`, 'Este lote ya existe con otra caducidad');
    await tx.lot.update({ where: { id: lot.id }, data: { expiresAt: toDate(expiresAt) } });
  }
  return lot.id;
}

interface Move {
  itemId: string;
  lotId: string | null;
  kind: MovementKind;
  delta: Prisma.Decimal | number;
  reason: string;
  date: Date;
  sourceActivityId?: string | null;
  orderId?: string | null;
  purchaseId?: string | null;
  /** Euros por unidad. Sin él, el movimiento va al coste medio del artículo. */
  unitCost?: Prisma.Decimal | number | null;
  reversesId?: string;
}
/** Error cuando no hay bastante: recibe lo que queda libre y lo que está reservado. */
type Short = (left: number, reserved: number) => HttpException;

const free = (row: { quantity: Prisma.Decimal; reserved: Prisma.Decimal }) =>
  row.quantity.minus(row.reserved);
const balance = async (tx: Tx, { itemId, lotId }: Pick<Move, 'itemId' | 'lotId'>) => {
  const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: itemId } });
  const lot = lotId ? await tx.lot.findUniqueOrThrow({ where: { id: lotId } }) : null;
  const left = lot ? Prisma.Decimal.min(free(lot), free(item)) : free(item);
  return { item, lot, left, reserved: (lot ?? item).reserved.toNumber() };
};

type Priced = { id: string; quantity: Prisma.Decimal; unitCost: Prisma.Decimal | null };

/** Lo que se movió sin saber su precio toma el primero que se conoce. */
export async function priceOld(tx: Tx, itemId: string, unitCost: Prisma.Decimal | number) {
  await tx.stockMovement.updateMany({ where: { itemId, unitCost: null }, data: { unitCost } });
}

/**
 * Coste medio después de sumar `value` euros a lo que hay, con `quantity` unidades al final. Si no queda
 * nada, o saldría negativo porque lo que entró caro ya se ha gastado, se mantiene el que había.
 */
function average(item: Priced, value: Prisma.Decimal, quantity: Prisma.Decimal) {
  if (!item.unitCost) return null;
  const total = item.quantity.times(item.unitCost).plus(value);
  if (!quantity.greaterThan(0) || total.lessThan(0)) return item.unitCost;
  return total.dividedBy(quantity).toDecimalPlaces(8);
}

/** Corrige el precio de una entrada. La diferencia va a lo que queda; lo gastado conserva su coste. */
export async function reprice(tx: Tx, movementId: string, unitCost: Prisma.Decimal | number) {
  const row = await tx.stockMovement.findUniqueOrThrow({
    where: { id: movementId },
    include: { item: true },
  });
  const left = Prisma.Decimal.min(row.delta, row.item.quantity);
  const change = new Prisma.Decimal(unitCost).minus(row.unitCost ?? 0).times(left);
  await tx.stockMovement.update({ where: { id: movementId }, data: { unitCost } });
  await tx.inventoryItem.update({
    where: { id: row.itemId },
    data: { unitCost: average(row.item, change, row.item.quantity) },
  });
}

/** Crea el movimiento y cambia los saldos. Los artículos tienen que estar ya bloqueados. */
export async function move(tx: Tx, who: Identity, m: Move, short: Short) {
  const { date, delta, unitCost, ...data } = m;
  const { item, lot, left, reserved } = await balance(tx, m);
  if (left.plus(delta).lessThan(0)) throw short(left.toNumber(), reserved);
  const quantity = item.quantity.plus(delta);
  const price = unitCost == null ? item.unitCost : new Prisma.Decimal(unitCost);
  if (price && !item.unitCost) await priceOld(tx, item.id, price);
  await tx.inventoryItem.update({
    where: { id: item.id },
    data: {
      quantity,
      unitCost: item.unitCost && price ? average(item, price.times(delta), quantity) : price,
    },
  });
  if (lot) await tx.lot.update({ where: { id: lot.id }, data: { quantity: lot.quantity.plus(delta) } });
  return tx.stockMovement.create({
    data: {
      ...data,
      delta,
      unitCost: price,
      reason: m.reason.slice(0, 200),
      performedAt: date,
      organizationId: who.organizationId,
      createdById: who.userId,
    },
  });
}

/** Reserva producto para un pedido o, con una cantidad negativa, lo libera. Con los artículos ya bloqueados. */
export async function reserve(
  tx: Tx,
  line: { itemId: string; lotId: string | null },
  quantity: Prisma.Decimal | number,
  short: Short,
) {
  const { item, lot, left, reserved } = await balance(tx, line);
  if (left.lessThan(quantity)) throw short(left.toNumber(), reserved);
  await tx.inventoryItem.update({
    where: { id: item.id },
    data: { reserved: item.reserved.plus(quantity) },
  });
  if (lot) await tx.lot.update({ where: { id: lot.id }, data: { reserved: lot.reserved.plus(quantity) } });
}

/** Anula un movimiento creando el contrario. */
export async function reverse(
  tx: Tx,
  who: Identity,
  row: Prisma.StockMovementGetPayload<{ include: { item: true } }>,
) {
  const { itemId, lotId, sourceActivityId, orderId, purchaseId, unitCost } = row;
  return move(
    tx,
    who,
    {
      itemId,
      lotId,
      sourceActivityId,
      orderId,
      purchaseId,
      unitCost,
      kind: row.kind as MovementKind,
      delta: row.delta.negated(),
      reason: `Anulación: ${row.reason}`,
      date: today(),
      reversesId: row.id,
    },
    (left, reserved) =>
      new ConflictException({
        code: 'sin_existencias',
        message: `No se puede anular: de ${amount(row.delta.toNumber(), row.item.unit)} que entraron, ${onlyLeft(left, reserved, row.item.unit).replace('Solo', 'solo')}`,
      }),
  );
}

const reasonOf = (kind: string, plot: string) =>
  `${ACTIVITY_LABELS[kind as ActivityInput['kind']]} en ${plot}`;

/**
 * Deja descontados los insumos que dice la labor. Lo que no ha cambiado se queda como está;
 * lo demás se anula y se vuelve a descontar. La labor tiene que estar ya bloqueada.
 */
export async function settleInputs(
  tx: Tx,
  who: Identity,
  activity: { id: string; kind: string; performedAt: Date; plot: { name: string } },
  inputs: ActivityInput['inputs'],
) {
  const before = await tx.stockMovement.findMany({
    where: { sourceActivityId: activity.id, delta: { lt: 0 }, ...live },
    include: { item: true },
  });
  if (!before.length && !inputs.length) return;
  const used = before.map((m) => m.itemId);
  const items = await lockItems(tx, who.organizationId, [...used, ...inputs.map((l) => l.itemId)]);
  const key = (l: { itemId: string; lotId: string | null }) => `${l.itemId}|${l.lotId}`;

  const wanted = new Map<string, { index: number; itemId: string; lotId: string | null; quantity: number }>();
  for (const [index, line] of inputs.entries()) {
    const item = pickItem(items, line.itemId, `inputs.${index}.itemId`, used);
    const lotId = await pickLot(tx, item, line.lotId, `inputs.${index}.lotId`);
    const entry = { index, itemId: item.id, lotId, quantity: line.quantity };
    if (wanted.has(key(entry)))
      throw fieldError(`inputs.${index}.itemId`, 'Este producto ya está en la lista');
    wanted.set(key(entry), entry);
  }

  const reason = reasonOf(activity.kind, activity.plot.name);
  const kept: string[] = [];
  for (const row of before) {
    if (wanted.get(key(row))?.quantity === -row.delta.toNumber()) {
      wanted.delete(key(row));
      kept.push(row.id);
    } else await reverse(tx, who, row);
  }
  if (kept.length)
    await tx.stockMovement.updateMany({
      where: { id: { in: kept } },
      data: { performedAt: activity.performedAt, reason: reason.slice(0, 200) },
    });
  for (const { index, itemId, lotId, quantity } of wanted.values())
    await move(
      tx,
      who,
      {
        itemId,
        lotId,
        kind: 'salida',
        delta: -quantity,
        reason,
        date: activity.performedAt,
        sourceActivityId: activity.id,
      },
      (left, reserved) =>
        fieldError(`inputs.${index}.quantity`, onlyLeft(left, reserved, items.get(itemId)!.unit)),
    );
}

/** Lo que ha entrado en el almacén de una cosecha. */
export async function storedFrom(tx: Tx, activityId: string) {
  const { _sum } = await tx.stockMovement.aggregate({
    where: { sourceActivityId: activityId, delta: { gt: 0 }, ...live },
    _sum: { delta: true },
  });
  return toNumber(_sum.delta) ?? 0;
}

/** Mete en el almacén una cosecha, entera o por partes, sin pasar de lo recogido. */
export async function storeHarvest(
  tx: Tx,
  who: Identity,
  activity: Prisma.ActivityGetPayload<{ include: { plot: { select: { name: true } } } }>,
  entry: EntryInput,
) {
  const items = await lockItems(tx, who.organizationId, [entry.itemId]);
  const item = pickItem(items, entry.itemId, 'entry.itemId');
  if (!sameUnit(item.unit, activity.quantityUnit))
    throw fieldError(
      'entry.itemId',
      `Este artículo se cuenta en ${item.unit} y la cosecha en ${activity.quantityUnit}`,
    );
  const left = (activity.quantity ?? new Prisma.Decimal(0)).minus(await storedFrom(tx, activity.id));
  if (left.lessThan(entry.quantity))
    throw fieldError(
      'entry.quantity',
      left.greaterThan(0)
        ? `De esta cosecha solo quedan ${amount(left.toNumber(), item.unit)} por guardar`
        : 'Esta cosecha ya está entera en el almacén',
    );
  const lotId = await entryLot(tx, item, entry, 'entry.');
  await move(
    tx,
    who,
    {
      itemId: item.id,
      lotId,
      kind: 'entrada',
      delta: entry.quantity,
      reason: reasonOf(activity.kind, activity.plot.name),
      date: activity.performedAt,
      sourceActivityId: activity.id,
    },
    () => fieldError('entry.quantity', 'Revisa la cantidad'),
  );
}
