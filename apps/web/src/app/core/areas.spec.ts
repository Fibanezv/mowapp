import type { CampaignView } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { areaBy, currentCampaign } from './areas';
import { SAMPLE_PLOT } from './series';

describe('areaBy', () => {
  const plot = (crop: string | null, areaHa: number | null) => ({ ...SAMPLE_PLOT, crop, areaHa });
  it('suma por grupo y ordena de mayor a menor', () => {
    const plots = [plot('Viña', 2), plot('Trigo', 5), plot('Viña', 4), plot(null, null)];
    expect(areaBy(plots, (p) => p.crop ?? 'Sin cultivo')).toEqual([
      { name: 'Viña', plots: 2, areaHa: 6 },
      { name: 'Trigo', plots: 1, areaHa: 5 },
      { name: 'Sin cultivo', plots: 1, areaHa: 0 },
    ]);
  });
});

describe('currentCampaign', () => {
  const campaign = (name: string, startDate: string | null, endDate: string | null, closed = false) =>
    ({ id: name, name, startDate, endDate, closed, plantings: 0 }) satisfies CampaignView;
  const old = campaign('2025', '2025-09-01', '2026-08-31');
  const now = campaign('2026', '2026-09-01', '2027-08-31');
  it('elige la que incluye hoy', () => {
    expect(currentCampaign([old, now], '2026-12-26')?.name).toBe('2026');
    expect(currentCampaign([now, old], '2026-01-10')?.name).toBe('2025');
  });
  it('sin ninguna en fecha, la abierta más reciente', () => {
    expect(currentCampaign([old, now], '2028-01-01')?.name).toBe('2026');
    expect(currentCampaign([old, { ...now, closed: true }], '2028-01-01')?.name).toBe('2025');
    expect(currentCampaign([{ ...now, closed: true }], '2026-12-26')).toBeNull();
  });
});
