import type { MetricCard } from '../ui/metric-cards';
import { longDate, num } from './format';
import { TONE } from './tones';
import { type Month, monthly, type Period } from './series';

export const add = (months: Month[]) => months.reduce((sum, m) => sum + m.value, 0);
export const spanText = (who: string, { from, to }: Period) =>
  `${who ? `${who}, del` : 'Del'} ${longDate(from)} al ${longDate(to)}`;

/** Las mismas fechas, un año antes. */
export const yearBefore = ({ from, to }: Period): Period => {
  const back = (date: string) => {
    const moved = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
    return moved.endsWith('02-29') ? moved.replace('02-29', '02-28') : moved;
  };
  return { from: back(from), to: back(to) };
};
/** Mientras se cambian las fechas llegan por separado: solo se comparan si son las que tocan. */
export const asBefore = (old: { range: Period } | null, range: Period) =>
  old?.range.from === yearBefore(range).from && old.range.to === yearBefore(range).to;
/** «Un año antes: 1.200 kg (+8 %)». Vacío si entonces no había nada. */
export function versus(now: number, before: number, write: (n: number) => string) {
  if (!before) return '';
  const share = Math.round(((now - before) / Math.abs(before)) * 100);
  // De un resultado negativo, o de casi nada, el porcentaje no dice nada.
  const text =
    before < 0 || Math.abs(share) > 300
      ? ''
      : ` (${share > 0 ? '+' : share < 0 ? '−' : ''}${num(Math.abs(share), 0)} %)`;
  return `Un año antes: ${write(before)}${text}`;
}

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
  before: T[] = [],
): MetricCard {
  const months = monthly(rows, range, amount);
  const top = months.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    color: TONE.sales,
    ...more,
    total: write(add(months)),
    note: top.value ? `Máximo en ${top.label}: ${write(top.value)}` : 'Nada en estas fechas',
    legend: [],
    months,
    extra: [],
    beside: [],
    describe,
    before: versus(
      add(months),
      before.reduce((sum, r) => sum + amount(r), 0),
      write,
    ),
  };
}
