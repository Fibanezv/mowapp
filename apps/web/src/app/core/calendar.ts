/* Fechas como texto AAAA-MM-DD, siempre en UTC para que el cambio de hora no mueva los días. */

export function addDays(iso: string, days: number): string {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Mismo día del mes que se indique, o el último si ese mes es más corto. */
export function addMonths(iso: string, months: number): string {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** De lunes a domingo. */
export function weekOf(iso: string): string[] {
  const monday = addDays(iso, -((new Date(iso).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Semanas completas que cubren el mes. */
export function monthOf(iso: string): string[] {
  const first = `${iso.slice(0, 7)}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const days: string[] = [];
  for (let day = weekOf(first)[0]!; day <= weekOf(last)[6]!; day = addDays(day, 1)) days.push(day);
  return days;
}
