import type { CostRow } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { costGroups } from './cost-groups';

const row = (plotId: string, crop: string | null, areaHa: number | null, labourCents: number): CostRow => ({
  plotId,
  plotName: `Parcela ${plotId}`,
  farmId: plotId === 'C' ? null : 'f1',
  farmName: plotId === 'C' ? null : 'Alta',
  areaHa,
  cropId: crop,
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
  it('por finca, con las parcelas sin finca aparte', () => {
    const groups = costGroups([...rows, row('C', null, 1, 0)], 'farm');
    expect(groups.map((g) => [g.name, g.detail, g.totalCents, g.place])).toEqual([
      ['Alta', 'Parcela A, Parcela B', 5200, { farmId: 'f1' }],
      ['Sin finca', 'Parcela C', 100, { farmId: 'none' }],
    ]);
  });
  it('por cultivo, con la superficie de sus parcelas', () => {
    const groups = costGroups(rows, 'crop');
    expect(groups.map((g) => [g.name, g.detail, g.totalCents, g.perHaCents, g.place])).toEqual([
      ['Olivo', 'Parcela A, Parcela B', 5000, 1000, {}],
      ['Sin indicar el cultivo', 'Parcela A', 200, 100, {}],
    ]);
  });
  it('sin la superficie de todas no hay coste por hectárea', () => {
    expect(costGroups([...rows, row('C', 'Olivo', null, 0)], 'crop')[0]!.perHaCents).toBeNull();
  });
});
