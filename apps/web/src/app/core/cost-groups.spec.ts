import type { CostRow } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { costGroups } from './cost-groups';

const row = (plotId: string, crop: string | null, areaHa: number | null, labourCents: number): CostRow => ({
  plotId,
  plotName: `Parcela ${plotId}`,
  areaHa,
  crop,
  labourCents,
  inputsCents: 100,
  expensesCents: 0,
});

describe('costes agrupados', () => {
  const rows = [row('A', 'Olivo', 2, 900), row('A', null, 2, 100), row('B', 'Olivo', 3, 3900)];

  it('por parcela, sin contar dos veces su superficie', () => {
    const groups = costGroups(rows, 'plot');
    expect(groups.map((g) => [g.name, g.detail, g.totalCents, g.perHaCents])).toEqual([
      ['Parcela B', 'Olivo', 4000, 1333],
      ['Parcela A', 'Olivo', 1200, 600],
    ]);
  });
  it('por cultivo, con la superficie de sus parcelas', () => {
    const groups = costGroups(rows, 'crop');
    expect(groups.map((g) => [g.name, g.detail, g.totalCents, g.perHaCents, g.plotId])).toEqual([
      ['Olivo', 'Parcela A, Parcela B', 5000, 1000, null],
      ['Sin indicar el cultivo', 'Parcela A', 200, 100, null],
    ]);
  });
  it('sin la superficie de todas no hay coste por hectárea', () => {
    expect(costGroups([...rows, row('C', 'Olivo', null, 0)], 'crop')[0]!.perHaCents).toBeNull();
  });
});
