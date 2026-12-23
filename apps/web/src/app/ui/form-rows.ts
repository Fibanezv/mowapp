import type { Values } from './form-dialog';

/**
 * Lista dentro de un formulario: `lines.0.itemId`, `lines.0.quantity`… Siempre hay una fila vacía al
 * final para añadir otra. Una fila cuenta si tiene valor en su primera clave.
 */
export class FormRows<K extends string> {
  constructor(
    private readonly prefix: string,
    private readonly keys: readonly [K, ...K[]],
  ) {}

  read(v: Values): Record<K, string>[] {
    const list: Record<K, string>[] = [];
    for (let i = 0; `${this.prefix}.${i}.${this.keys[0]}` in v; i++) {
      const row = this.row((key) => String(v[`${this.prefix}.${i}.${key}`] ?? ''));
      if (row[this.keys[0]]) list.push(row);
    }
    return list;
  }

  write(v: Values, rows: Record<K, string>[]): Values {
    const next = Object.fromEntries(Object.entries(v).filter(([key]) => !key.startsWith(`${this.prefix}.`)));
    [...rows, this.row(() => '')].forEach((row, i) => {
      for (const key of this.keys) next[`${this.prefix}.${i}.${key}`] = row[key];
    });
    return next;
  }

  private row(value: (key: K) => string) {
    return Object.fromEntries(this.keys.map((key) => [key, value(key)])) as Record<K, string>;
  }
}
