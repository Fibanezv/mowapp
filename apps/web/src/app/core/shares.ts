import { REST, SERIES } from './tones';

export interface Share {
  id: string;
  name: string;
  link?: string | string[];
  total: string;
  /** `fill`: color de esa parte, cuando ya tiene el suyo en toda la aplicación. */
  parts: { name: string; value: number; text: string; fill?: string }[];
}

/** Lo que sale en varias barras lleva el mismo color en todas; cada barra completa con los que le quedan libres. */
export function paint(items: Pick<Share, 'parts'>[]): Map<string, string>[] {
  const bars = items.map(({ parts }) =>
    parts.length > 1 ? parts.filter((p) => !p.fill).map((p) => p.name) : [],
  );
  const all = bars.flat();
  const common = [...new Set(all.filter((name, i) => all.indexOf(name) !== i))];
  const fixed = new Map(common.map((name, i) => [name, SERIES[i] ?? REST]));
  return bars.map((names) => {
    const used = new Set(names.map((name) => fixed.get(name)));
    const free = SERIES.filter((color) => !used.has(color));
    return new Map(names.map((name) => [name, fixed.get(name) ?? free.shift() ?? REST]));
  });
}

/** Las partes con nombre y, si hay más, una con lo que suman las demás. */
export function topParts<T extends { value: number }>(
  parts: (T & { name: string; text: string })[],
  count: number,
  write: (value: number) => string,
): Share['parts'] {
  if (parts.length <= count + 1) return parts;
  const value = parts.slice(count).reduce((s, p) => s + p.value, 0);
  return [...parts.slice(0, count), { name: 'Lo demás', value, text: write(value), fill: REST }];
}
