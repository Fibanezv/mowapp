import { describe, expect, it } from 'vitest';
import { asBefore, versus, yearBefore } from './metric';

const kilos = (n: number) => `${n} kg`;

describe('comparación con el año anterior', () => {
  it('toma las mismas fechas y salva el 29 de febrero', () => {
    expect(yearBefore({ from: '2028-02-29', to: '2028-12-31' })).toEqual({
      from: '2027-02-28',
      to: '2027-12-31',
    });
  });
  it('solo compara si las cifras antiguas son de esas fechas', () => {
    const range = { from: '2026-01-01', to: '2026-12-31' };
    expect(asBefore({ range: { from: '2025-01-01', to: '2025-12-31' } }, range)).toBe(true);
    expect(asBefore({ range }, range)).toBe(false);
    expect(asBefore(null, range)).toBe(false);
  });
  it('dice cuánto cambia, y calla si no hay con qué comparar', () => {
    expect(versus(108, 100, kilos)).toBe('Un año antes: 100 kg (+8 %)');
    expect(versus(50, 100, kilos)).toBe('Un año antes: 100 kg (−50 %)');
    expect(versus(5, 0, kilos)).toBe('');
    expect(versus(900, 100, kilos)).toBe('Un año antes: 100 kg');
    expect(versus(10, -5, kilos)).toBe('Un año antes: -5 kg');
  });
});
