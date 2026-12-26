import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { lineCents, ORDER_STATUS_LABELS, type OrderLineInput, type OrderStatus } from '@mowapp/shared';
import type { Identity } from '../../common/access.js';
import { fieldError } from '../../common/errors.js';
import { orderDetailInclude } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { Prisma } from '../../generated/prisma/client.js';
import { lockItems, onlyLeft, pickItem, pickLot, reserve } from '../stock/ledger.js';

/*
 * Orden de bloqueo: contador, pedido, cliente y artículos. Quien cambia un pedido, sus cobros o sus
 * devoluciones bloquea antes su fila: así los importes y las existencias se tocan una sola vez.
 */

type Tx = Prisma.TransactionClient;
type Items = Awaited<ReturnType<typeof lockItems>>;

/** Los que cuentan como venta. */
export const SOLD: OrderStatus[] = ['confirmed', 'delivered'];

export const refuse = (message: string, code = 'conflicto') => new ConflictException({ code, message });
export const keyReused = () => refuse('Esta operación ya se guardó con otros datos', 'clave_repetida');

/** Huella de un formulario ya validado, para reconocer un reintento. */
export const fingerprint = (input: object) =>
  createHash('sha256').update(JSON.stringify(input)).digest('hex');

/** Bloquea el pedido y lo lee con sus líneas. */
export async function lockOrder(tx: Tx, who: Identity, id: string) {
  const { organizationId } = who;
  await tx.$queryRaw`SELECT id FROM sales_orders WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
  const include = {
    lines: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
  } satisfies Prisma.SalesOrderInclude;
  return mustExist(await tx.salesOrder.findFirst({ where: { id, organizationId }, include }));
}
export const readOrder = (tx: Tx, id: string) =>
  tx.salesOrder.findUniqueOrThrow({ where: { id }, include: orderDetailInclude });

/** Comprueba el estado; si es otro, puede que alguien lo acabe de cambiar. */
export function mustBe(order: { status: string }, ...allowed: OrderStatus[]) {
  const status = order.status as OrderStatus;
  if (!allowed.includes(status))
    throw refuse(`Este pedido está ${ORDER_STATUS_LABELS[status].toLowerCase()} y no admite este cambio`);
}

/** Bloquea al cliente, para que nadie lo borre a la vez. Uno archivado solo vale si ya estaba puesto. */
export async function pickCustomer(tx: Tx, organizationId: string, id: string, current?: string) {
  await tx.$queryRaw`SELECT id FROM customers WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
  const row = await tx.customer.findFirst({ where: { id, organizationId } });
  if (!row || (row.archivedAt && id !== current))
    throw fieldError('customerId', 'Elige un cliente de la lista');
}

/** Siguiente número. Los pedidos nuevos de una empresa esperan su turno en esta fila. */
export async function nextNumber(tx: Tx, organizationId: string) {
  await tx.$executeRaw`INSERT INTO order_counters (organization_id, last_number) VALUES (${organizationId}, 1)
    ON DUPLICATE KEY UPDATE last_number = last_number + 1`;
  return (await tx.orderCounter.findUniqueOrThrow({ where: { organizationId } })).lastNumber;
}

/** Parcelas de la empresa que se pueden elegir: las que están en uso y las que ya estaban puestas. */
export async function usablePlots(
  tx: Tx,
  organizationId: string,
  lines: { plotId: string | null }[],
  current: string[],
) {
  const wanted = lines.flatMap((l) => l.plotId ?? []);
  if (!wanted.length) return new Set<string>();
  const rows = await tx.plot.findMany({ where: { organizationId, id: { in: wanted } } });
  return new Set(rows.filter((p) => !p.archivedAt || current.includes(p.id)).map((p) => p.id));
}

/** Líneas listas para guardar. Los artículos tienen que estar ya bloqueados. */
export async function buildLines(
  tx: Tx,
  organizationId: string,
  items: Items,
  lines: OrderLineInput[],
  current: { items: string[]; plots: string[] } = { items: [], plots: [] },
) {
  const plots = await usablePlots(tx, organizationId, lines, current.plots);
  const rows = [];
  for (const [position, l] of lines.entries()) {
    const item = l.itemId ? pickItem(items, l.itemId, `lines.${position}.itemId`, current.items) : null;
    if (l.plotId && !plots.has(l.plotId))
      throw fieldError(`lines.${position}.plotId`, 'Elige una parcela de la lista');
    rows.push({
      position,
      description: l.description ?? item!.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      totalCents: lineCents(l.quantity, l.unitPrice),
      inventoryItemId: item?.id ?? null,
      lotId: item && l.lotId ? await pickLot(tx, item, l.lotId, `lines.${position}.lotId`) : null,
      plotId: l.lotId ? null : l.plotId,
      unit: item?.unit ?? null,
    });
  }
  return rows;
}

interface StockLine {
  inventoryItemId?: string | null;
  lotId?: string | null;
  quantity: Prisma.Decimal | number;
}
/** Líneas que salen del almacén, con su posición en el pedido. */
export const stockLines = (lines: StockLine[]) =>
  lines.flatMap((l, index) =>
    l.inventoryItemId
      ? [
          {
            index,
            itemId: l.inventoryItemId,
            lotId: l.lotId ?? null,
            quantity: new Prisma.Decimal(l.quantity),
          },
        ]
      : [],
  );

/** Reserva todo el pedido o, si algo no alcanza, nada. */
export async function reserveLines(tx: Tx, items: Items, lines: StockLine[]) {
  for (const line of stockLines(lines)) {
    const item = items.get(line.itemId)!;
    if (item.trackLots && !line.lotId)
      throw fieldError(`lines.${line.index}.lotId`, `Elige el lote de ${item.name}`);
    await reserve(tx, line, line.quantity, (left, reserved) =>
      fieldError(`lines.${line.index}.quantity`, `${item.name}: ${onlyLeft(left, reserved, item.unit)}`),
    );
  }
}
export async function releaseLines(tx: Tx, lines: StockLine[]) {
  for (const line of stockLines(lines))
    await reserve(tx, line, line.quantity.negated(), () => refuse('No se ha podido liberar la reserva'));
}

/** Un artículo archivado no puede volver a tener existencias. */
export function mustBeActive(items: Items) {
  for (const item of items.values())
    if (item.archivedAt) throw refuse(`«${item.name}» está archivado. Recupéralo antes en Almacén.`);
}
