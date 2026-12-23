import { describe, expect, it } from 'vitest';
import { expiry, quantity } from './format';

describe('almacén', () => {
  it('muestra las cantidades con sus decimales', () => {
    expect(quantity(1234.125, 'kg')).toBe('1.234,125 kg');
    expect(quantity(3, 't')).toBe('3 t');
  });
  it('avisa de un lote caducado o al que le queda un mes', () => {
    const warn = (day: string) => expiry(day, '2026-06-01').warn;
    expect(['2026-05-31', '2026-07-01', '2026-07-02'].map(warn)).toEqual([true, true, false]);
    expect(expiry('2026-05-31', '2026-06-01').text).toMatch(/^Caducó/);
  });
});
