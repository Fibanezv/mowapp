import type { Page } from '@mowapp/shared';
import type { Records } from './records';
import { todayIso } from './format';

/** Un número va sin puntos y con coma, para que la hoja de cálculo lo pueda sumar. */
const cell = (value: string | number | null) => {
  if (typeof value === 'number') return String(value).replace('.', ',');
  // Un texto que empieza así se tomaría por una fórmula.
  const text = (value ?? '').replace(/^(?=[=+\-@\t\r])/, "'");
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Tabla en el formato que Excel abre directamente en español. */
export const toSheet = (head: string[], rows: (string | number | null)[][]) =>
  `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}`;

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name} ${todayIso()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** Todas las páginas de una lista. */
export async function everything<T>(records: Records, path: string, params: Record<string, string>) {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ ...params, page: String(page), pageSize: '100' });
    const { items, total } = await records.get<Page<T>>(`${path}?${query}`);
    all.push(...items);
    if (all.length >= total || !items.length) return all;
  }
}
