import type { MetricCard } from '../ui/metric-cards';
import { longDate } from './format';
import { type Month, monthly, type Period } from './series';

export const add = (months: Month[]) => months.reduce((sum, m) => sum + m.value, 0);
export const spanText = (who: string, { from, to }: Period) =>
  `${who ? `${who}, del` : 'Del'} ${longDate(from)} al ${longDate(to)}`;

/** Tarjeta de una sola cifra sumada por meses, con su total y su mes más alto. */
export function simpleCard<T extends { month: string }>(
  rows: T[],
  range: Period,
  amount: (row: T) => number,
  write: (n: number) => string,
  {
    describe = write,
    ...more
  }: Pick<MetricCard, 'title' | 'icon' | 'none' | 'parts' | 'link' | 'query'> & {
    color?: string;
    /** Lo que se lee al pasar por una barra, si no es la misma cifra. */
    describe?: (n: number) => string;
  },
): MetricCard {
  const months = monthly(rows, range, amount);
  const top = months.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    color: 'var(--mark)',
    ...more,
    total: write(add(months)),
    note: top.value ? `Máximo en ${top.label}: ${write(top.value)}` : 'Nada en estas fechas',
    legend: [],
    months,
    extra: [],
    beside: [],
    describe,
  };
}
