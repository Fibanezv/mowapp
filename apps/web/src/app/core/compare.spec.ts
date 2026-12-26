import { describe, expect, it } from 'vitest';
import { align, place, running, ticks } from './compare';

describe('comparación entre campañas', () => {
  it('pone cada mes encima del mismo mes', () => {
    const { labels, shifts } = align([
      { from: '2026-09-01', to: '2027-08-31' },
      { from: '2025-09-01', to: '2026-08-31' },
    ]);
    expect(shifts).toEqual([0, 0]);
    expect(labels).toHaveLength(12);
    expect([labels[0], labels[11]]).toEqual(['sep', 'ago']);
  });
  it('hace sitio a la que empieza en otro mes', () => {
    const { labels, shifts } = align([
      { from: '2026-10-01', to: '2027-09-30' },
      { from: '2025-08-15', to: '2026-07-31' },
      { from: '2024-12-01', to: '2025-01-31' },
    ]);
    expect(shifts).toEqual([2, 0, 4]);
    expect(labels).toHaveLength(14);
    expect(labels[0]).toBe('ago');
    expect(place([5, 6], 4, 7)).toEqual([null, null, null, null, 5, 6, null]);
  });
  it('acumula hasta donde hay datos', () => {
    expect(running([1, 0, 3, null])).toEqual([1, 1, 4, null]);
  });
  it('da marcas redondas y siempre con el cero', () => {
    expect(ticks([0, 3725])).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(ticks([-300, 900])).toEqual([-500, 0, 500, 1000]);
    expect(ticks([0, 0])).toEqual([0]);
  });
});
