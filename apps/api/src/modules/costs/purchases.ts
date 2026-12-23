import {
  lineCents,
  type PurchaseLineInput,
  type PurchaseStatus,
  PURCHASE_STATUS_LABELS,
} from '@mowapp/shared';
import type { Identity } from '../../common/access.js';
import { fieldError } from '../../common/errors.js';
import { isoDate, purchaseDetailInclude, toDate } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { mustBeActive, refuse } from '../sales/orders.js';
import { entryLot, lockItems, move, pickItem } from '../stock/ledger.js';

/* Orden de bloqueo: compra, proveedor y artículos. */

type Tx = Prisma.TransactionClient;
type Items = Awaited<ReturnType<typeof lockItems>>;

/** Bloquea la compra y la lee con sus líneas. */
export async function lockPurchase(tx: Tx, who: Identity, id: string) {
  const { organizationId } = who;
  await tx.$queryRaw`SELECT id FROM purchases WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
  const include = {
    lines: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
  } satisfies Prisma.PurchaseInclude;
  return mustExist(await tx.purchase.findFirst({ where: { id, organizationId }, include }));
}
type Locked = Awaited<ReturnType<typeof lockPurchase>>;

export const readPurchase = (tx: Tx, id: string) =>
  tx.purchase.findUniqueOrThrow({ where: { id }, include: purchaseDetailInclude });

/** Comprueba el estado; si es otro, puede que alguien lo acabe de cambiar. */
export function mustBe(purchase: { status: string }, allowed: PurchaseStatus) {
  const status = purchase.status as PurchaseStatus;
  if (status !== allowed)
    throw refuse(`Esta compra está ${PURCHASE_STATUS_LABELS[status].toLowerCase()} y no admite este cambio`);
}

/** Bloquea al proveedor, para que nadie lo borre a la vez. Uno archivado solo vale si ya estaba puesto. */
export async function pickSupplier(tx: Tx, organizationId: string, id: string, current?: string | null) {
  await tx.$queryRaw`SELECT id FROM suppliers WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
  const row = await tx.supplier.findFirst({ where: { id, organizationId } });
  if (!row || (row.archivedAt && id !== current))
    throw fieldError('supplierId', 'Elige un proveedor de la lista');
}

/** Líneas listas para guardar. Los artículos tienen que estar ya bloqueados. */
export const buildLines = (items: Items, lines: PurchaseLineInput[], current: string[] = []) =>
  lines.map((l, position) => {
    const item = l.itemId ? pickItem(items, l.itemId, `lines.${position}.itemId`, current) : null;
    return {
      position,
      description: l.description ?? item!.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      totalCents: lineCents(l.quantity, l.unitPrice),
      inventoryItemId: item?.id ?? null,
      unit: item?.unit ?? null,
      lotCode: item?.trackLots ? l.lotCode : null,
      expiresAt: item?.trackLots ? toDate(l.expiresAt) : null,
    };
  });

export const itemsOf = (lines: { inventoryItemId?: string | null }[]) =>
  lines.flatMap((l) => l.inventoryItemId ?? []);

/** Mete la compra en el almacén, cada línea a su precio. Con la compra y los artículos ya bloqueados. */
export async function receive(tx: Tx, who: Identity, purchase: Locked, items: Items, date: Date) {
  mustBeActive(items);
  for (const [index, line] of purchase.lines.entries()) {
    const item = line.inventoryItemId ? items.get(line.inventoryItemId)! : null;
    if (!item) continue;
    const lotId = await entryLot(
      tx,
      item,
      { lotCode: line.lotCode, expiresAt: isoDate(line.expiresAt) },
      `lines.${index}.`,
    );
    const { id: movementId } = await move(
      tx,
      who,
      {
        itemId: item.id,
        lotId,
        kind: 'entrada',
        delta: line.quantity,
        reason: 'Compra',
        date,
        purchaseId: purchase.id,
        unitCost: line.unitPrice,
      },
      () => fieldError(`lines.${index}.quantity`, 'Revisa la cantidad'),
    );
    await tx.purchaseLine.update({ where: { id: line.id }, data: { movementId } });
  }
  await tx.purchase.update({ where: { id: purchase.id }, data: { status: 'received', receivedAt: date } });
}
