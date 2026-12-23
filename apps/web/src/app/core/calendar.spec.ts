import { describe, expect, it } from 'vitest';
import { addDays, addMonths, monthOf, weekOf } from './calendar';

describe('calendario', () => {
  it('la semana empieza en lunes', () => {
    expect(weekOf('2026-12-23')[0]).toBe('2026-12-21');
    expect(weekOf('2026-12-27')[6]).toBe('2026-12-27');
  });
  it('el mes cubre semanas completas', () => {
    const days = monthOf('2026-12-23');
    expect([days[0], days.at(-1), days.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
    expect(monthOf('2027-02-10')).toHaveLength(28);
  });
  it('no se descoloca con el cambio de hora ni con meses cortos', () => {
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });
});
