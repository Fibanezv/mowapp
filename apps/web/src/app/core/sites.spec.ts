import { describe, expect, it } from 'vitest';
import { SAMPLE_PLOT } from './series';
import { groupByFarm } from './sites';

const plot = (id: string, farmId: string | null, lon: number) => ({
  ...SAMPLE_PLOT,
  id,
  farmId,
  ring: [
    [lon, 40],
    [lon + 0.001, 40],
    [lon + 0.001, 40.001],
    [lon, 40.001],
    [lon, 40],
  ] as [number, number][],
});

describe('parcelas por finca', () => {
  const farms = [
    { id: 'a', name: 'Alta' },
    { id: 'b', name: 'Baja' },
  ];
  it('cada parcela va con su finca y las sueltas, aparte', () => {
    const sites = groupByFarm(farms, [plot('1', 'a', -1), plot('2', null, -1), plot('3', 'a', -1.1)]);
    expect(sites.map((s) => [s.id, s.name, s.plots.map((p) => p.id)])).toEqual([
      ['a', 'Alta', ['1', '3']],
      ['b', 'Baja', []],
      ['none', 'Sin finca', ['2']],
    ]);
  });
  it('una finca lejana no encoge el plano de las demás', () => {
    const sites = groupByFarm(farms, [plot('1', 'a', -1), plot('2', 'b', -5)]);
    expect(sites.map((s) => Math.round(s.scene.shapes[0]!.width))).toEqual([100, 100]);
  });
  it('sin fincas hay un solo grupo, y sin parcelas ninguno', () => {
    expect(groupByFarm([], [plot('1', null, -1)])).toHaveLength(1);
    expect(groupByFarm([], [])).toEqual([]);
  });
});
