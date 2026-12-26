import type { StockFigure } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { stockLevels } from './stock';

const row = (month: string, flow: StockFigure['flow'], quantity: number) =>
  ({ month, flow, quantity }) as StockFigure;
const rows = [
  row('2026-01', 'in', 100),
  row('2026-02', 'sale', 30),
  row('2026-02', 'work', 10),
  row('2026-04', 'other', 20),
];

describe('existencias por meses', () => {
  it('se cuentan hacia atrás desde las de ahora', () => {
    expect(stockLevels(40, rows, ['2026-01', '2026-02', '2026-03', '2026-04'])).toEqual([100, 60, 60, 40]);
    expect(stockLevels(0.3, [row('2026-02', 'in', 0.1)], ['2026-01', '2026-02'])).toEqual([0.2, 0.3]);
  });
});
