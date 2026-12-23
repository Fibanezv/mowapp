import { describe, expect, it } from 'vitest';
import { cents, within } from './place';

const rows = [
  { plotId: 'a', farmId: 'norte', paidCents: 100, pendingCents: 20 },
  { plotId: 'b', farmId: 'norte', paidCents: 1, pendingCents: 0 },
  { plotId: 'c', farmId: null, paidCents: 0, pendingCents: 7 },
  // Una venta de la que no se sabe la parcela.
  { plotId: null, farmId: null, paidCents: 50, pendingCents: 0 },
];

describe('cifras por finca y parcela', () => {
  it('cada una suma solo lo suyo', () => {
    expect(cents(within(rows, { farmId: 'norte' }))).toBe(121);
    expect(cents(within(rows, { farmId: 'norte', plotId: 'b' }))).toBe(1);
    expect(cents(within(rows, {}))).toBe(178);
  });
  it('lo que no tiene parcela no es de las parcelas sin finca', () =>
    expect(cents(within(rows, { farmId: 'none' }))).toBe(7));
});
