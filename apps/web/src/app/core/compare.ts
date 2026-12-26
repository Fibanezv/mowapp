import { MONTHS } from './format';
import type { Period } from './series';

const monthOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

/** Pone varios periodos en los mismos doce meses del año, para ver octubre encima de octubre. */
export function align(periods: Period[]) {
  const starts = periods.map((p) => monthOf(p.from));
  const first = starts[0] ?? 0;
  // Meses que empieza antes o después que el primero, sin contar los años: de -6 a 5.
  const offsets = starts.map((s) => ((((s - first + 6) % 12) + 12) % 12) - 6);
  const low = Math.min(0, ...offsets);
  const shifts = offsets.map((o) => o - low);
  const length = Math.max(0, ...periods.map((p, i) => shifts[i]! + monthOf(p.to) - starts[i]! + 1));
  const labels = Array.from({ length }, (_, i) => MONTHS[(((first + low + i) % 12) + 12) % 12]!);
  return { labels, shifts };
}

/** Coloca los valores en su sitio. Fuera de ellos no hay dato, que no es lo mismo que cero. */
export const place = (values: (number | null)[], shift: number, length: number) =>
  Array.from({ length }, (_, i) => values[i - shift] ?? null);

/** Lo que se lleva sumado en cada mes. */
export function running(values: (number | null)[]) {
  let sum = 0;
  return values.map((v) => (v === null ? null : (sum += v)));
}

/** Marcas redondas de un eje que abarca el cero y todos los valores. */
export function ticks(values: number[]) {
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  if (low === high) return [0];
  const raw = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((n) => n * power >= raw * 0.999)! * power;
  const from = Math.floor(low / step + 1e-9);
  const to = Math.ceil(high / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}
