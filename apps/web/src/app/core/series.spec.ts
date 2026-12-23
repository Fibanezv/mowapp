import type { PlotView } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { dueLabel, duration } from './format';
import { aerial, monthly } from './series';

describe('plano de parcelas', () => {
  it('conserva la proporción y toma la dirección del lado largo', () => {
    const ring: PlotView['ring'] = [
      [0, 0],
      [0.02, 0],
      [0.02, -0.01],
      [0, -0.01],
      [0, 0],
    ];
    const plot = {
      id: 'p',
      name: 'P',
      kind: 'parcela',
      crop: 'Trigo',
      variety: null,
      plantedAt: null,
      areaHa: 1,
    };
    const { shapes, height } = aerial([{ ...plot, location: null, center: null, ring }]);
    expect(height).toBeCloseTo(50, 0);
    expect(shapes[0]).toMatchObject({ family: 'cereal', width: 100 });
    expect(Math.abs(shapes[0]!.angle) % 180).toBe(0);
  });
  it('no falla sin parcelas', () => expect(aerial([]).shapes).toEqual([]));
});

describe('series', () => {
  it('suma por mes y descarta lo que queda fuera', () => {
    const rows = [
      { date: '2026-12-01', n: 2 },
      { date: '2026-12-23', n: 3 },
      { date: '2026-01-10', n: 1 },
      { date: '2025-12-31', n: 9 },
      { date: '2027-01-01', n: 9 },
    ];
    const months = monthly(rows, '2026-12-23', (r) => r.n);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ key: '2026-01', label: 'ene', value: 1 });
    expect(months[11]).toEqual({ key: '2026-12', label: 'dic', value: 5 });
    expect(months.reduce((s, m) => s + m.value, 0)).toBe(6);
  });
});

describe('formato', () => {
  it('explica los vencimientos', () => {
    expect(dueLabel('2026-12-23', '2026-12-23')).toBe('Hoy');
    expect(dueLabel('2026-12-21', '2026-12-23')).toBe('Hace 2 días');
    expect(dueLabel(null)).toBe('Sin fecha');
  });
  it('escribe duraciones', () => {
    expect(duration(90)).toBe('1 h 30 min');
    expect(duration(120)).toBe('2 h');
    expect(duration(0)).toBe('0 min');
  });
});
