import { describe, expect, it } from 'vitest';
import { alertsOf, windFrom } from './weather';

describe('tiempo', () => {
  it('dice de dónde viene el viento', () => {
    expect([0, 44, 180, 270, 350].map(windFrom)).toEqual(['N', 'NE', 'S', 'O', 'N']);
  });
  it('avisa de heladas y rachas fuertes', () => {
    const days = [
      { min: 0, gustMax: 20, name: 'lun' },
      { min: 4, gustMax: 50, name: 'mar' },
    ];
    expect(alertsOf(days, (d) => d.name).map((a) => a.text)).toEqual(['Helada: lun', 'Viento fuerte: mar']);
    expect(alertsOf([{ min: 1, gustMax: 49 }], () => '')).toEqual([]);
  });
});
