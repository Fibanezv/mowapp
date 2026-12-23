const numbers = [0, 1, 2, 3].map(
  (maximumFractionDigits) => new Intl.NumberFormat('es-ES', { maximumFractionDigits, useGrouping: 'always' }),
);
const euro = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always',
});
const day = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' });

export const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const num = (n: number, decimals = 1) => numbers[decimals]!.format(n);
export const eur = (cents: number) => euro.format(cents / 100);
export const shortDate = (iso: string) => day.format(new Date(iso));
export const longDate = (iso: string) => fullDay.format(new Date(iso));
export const weekdayName = (iso: string) => weekday.format(new Date(iso));

const wholeDay = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const dayName = (iso: string) => capital(wholeDay.format(new Date(iso)));
export const monthName = (iso: string) => capital(month.format(new Date(iso)));
/** Número para un campo de formulario: coma decimal y sin puntos de millar. */
export const fieldNumber = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export const todayIso = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export const dayDiff = (iso: string, from = todayIso()) =>
  Math.round((Date.parse(iso) - Date.parse(from)) / 86_400_000);

export function dueLabel(iso: string | null, from = todayIso()): string {
  if (!iso) return 'Sin fecha';
  const days = dayDiff(iso, from);
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  if (days === -1) return 'Ayer';
  return days < 0 ? `Hace ${-days} días` : days < 7 ? `En ${days} días` : shortDate(iso);
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${num(h)} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
}

/** Cantidad de almacén, con hasta tres decimales. */
export const quantity = (n: number, unit: string) => `${num(n, 3)} ${unit}`;

const unitPrice = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
  useGrouping: 'always',
});
/** Importe en euros con céntimos, o con más decimales si los tiene. */
export const price = (euros: number) => unitPrice.format(euros);

/** Importe guardado en céntimos. */
export const money = (cents: number) => price(cents / 100);

/** Caducidad de un lote. Avisa cuando falta un mes o menos. */
export function expiry(iso: string, from = todayIso()): { text: string; warn: boolean } {
  const days = dayDiff(iso, from);
  if (days < 0) return { text: `Caducó el ${longDate(iso)}`, warn: true };
  return { text: `${days ? 'Caduca el' : 'Caduca hoy,'} ${longDate(iso)}`, warn: days <= 30 };
}
