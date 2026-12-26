import type { ItemCategory, StockFigure } from '@mowapp/shared';

/** Material es lo que se compra para trabajar: lo que se gasta y las herramientas. */
export type StockGroup = 'all' | 'material' | 'harvest';
export const inGroup = (category: ItemCategory, group: StockGroup) =>
  group === 'all' || (category === 'cosecha') === (group === 'harvest');

/** Con signo: lo que un movimiento suma o resta. */
const net = (rows: StockFigure[]) =>
  rows.reduce((sum, r) => sum + (r.flow === 'in' ? r.quantity : -r.quantity), 0);
const tidy = (n: number) => +n.toFixed(3);

/** Existencias al acabar cada mes, contando hacia atrás desde las del final. */
export function stockLevels(end: number, rows: StockFigure[], months: string[]): number[] {
  const levels: number[] = [];
  let left = end;
  for (const month of [...months].reverse()) {
    levels.unshift(Math.max(0, tidy(left)));
    left -= net(rows.filter((r) => r.month === month));
  }
  return levels;
}

/** Columnas de una rejilla de fichas, para que no quede hueco al lado ni una suelta en la última fila. */
export const cardColumns = (n: number) =>
  n === 1
    ? 'sm:grid-cols-1!'
    : n === 2
      ? 'xl:grid-cols-2'
      : n % 4 === 0
        ? 'xl:grid-cols-4'
        : n === 5
          ? 'xl:grid-cols-5'
          : n % 3 === 0
            ? 'xl:grid-cols-3'
            : 'xl:grid-cols-4';
