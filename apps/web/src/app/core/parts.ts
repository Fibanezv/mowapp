import type { ItemCategory, ItemView } from '@mowapp/shared';
import type { Good } from '../art/goods';
import { quantity } from './format';

/** Suma por nombre, de mayor a menor. */
export function sums<T>(rows: T[], name: (row: T) => string, amount: (row: T) => number) {
  const parts = new Map<string, number>();
  for (const row of rows) parts.set(name(row), (parts.get(name(row)) ?? 0) + amount(row));
  return [...parts]
    .map(([name, value]) => ({ name, value }))
    .filter((p) => p.value)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'));
}

/** Las primeras partes con su nombre y las demás juntas. */
export function share(
  parts: { name: string; value: number }[],
  write: (n: number) => string,
  { top = 4, rest = 'Los demás' } = {},
) {
  const others = parts.slice(top).reduce((sum, p) => sum + p.value, 0);
  return [...parts.slice(0, top), ...(others ? [{ name: rest, value: others }] : [])].map((p) => ({
    name: p.name,
    text: write(p.value),
  }));
}

/** Cantidad de un producto, si todo va en la misma unidad. */
export function amountOf(rows: { unit: string | null; quantity: number }[]) {
  const [unit, ...others] = new Set(rows.map((r) => r.unit));
  return unit && !others.length
    ? quantity(+rows.reduce((sum, r) => sum + r.quantity, 0).toFixed(3), unit)
    : '';
}

/** Los artículos con más importe, para dibujarlos. Los archivados se dibujan por su nombre y su unidad. */
export function goodsOf(
  rows: { itemId: string | null; name: string; unit: string | null; cents: number }[],
  items: ItemView[],
  category: ItemCategory,
  top = 3,
): Good[] {
  return sums(
    rows.filter((r) => r.itemId),
    (r) => r.itemId!,
    (r) => r.cents,
  )
    .slice(0, top)
    .map(({ name: id }) => {
      const row = rows.find((r) => r.itemId === id)!;
      return items.find((i) => i.id === id) ?? { name: row.name, unit: row.unit ?? '', category, crop: null };
    });
}
