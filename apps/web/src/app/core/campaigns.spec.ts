import type { CampaignView, PlantingView } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { progressOf, sown, stateOf } from './campaigns';
import { SAMPLE_PLOT } from './series';

const campaign = (startDate: string | null, endDate: string | null, closed = false): CampaignView => ({
  id: 'c',
  name: '2026/27',
  startDate,
  endDate,
  closed,
  plantings: 0,
});

describe('campañas', () => {
  it('dice en qué punto está', () => {
    const at = (today: string) => stateOf(campaign('2026-09-01', '2027-08-31'), today).label;
    expect([at('2026-08-31'), at('2026-09-01'), at('2027-08-31'), at('2027-09-01')]).toEqual([
      'Sin empezar',
      'En curso',
      'En curso',
      'Terminada, sin cerrar',
    ]);
    expect(stateOf(campaign('2026-09-01', '2027-08-31', true), '2026-12-01').label).toBe('Cerrada');
    expect(stateOf(campaign(null, null), '2026-12-01').label).toBe('Sin fechas');
  });
  it('cuenta los días sin salirse de sus fechas', () => {
    const days = (today: string) => progressOf(campaign('2026-01-01', '2026-01-10'), today);
    expect([days('2025-12-01'), days('2026-01-01'), days('2026-01-10'), days('2026-05-01')]).toEqual([
      { day: 0, total: 10 },
      { day: 1, total: 10 },
      { day: 10, total: 10 },
      { day: 10, total: 10 },
    ]);
    expect(progressOf(campaign('2026-01-01', null), '2026-01-05')).toBeNull();
  });
  it('suma una vez cada parcela, aunque se siembre dos veces lo mismo', () => {
    const plots = ['a', 'b'].map((id, i) => ({ ...SAMPLE_PLOT, id, areaHa: i + 1 }));
    const row = (crop: string, plotId: string) => ({ crop, plotId }) as PlantingView;
    const rows = sown([row('Trigo', 'a'), row('Trigo', 'a'), row('Cebada', 'b')], plots);
    expect(rows.map((r) => [r.name, r.areaHa])).toEqual([
      ['Cebada', 2],
      ['Trigo', 1],
    ]);
  });
});
