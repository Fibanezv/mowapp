import { describe, expect, it } from 'vitest';
import { alertsOf, windFrom } from './weather';

describe('tiempo', () => {
  it('dice de dónde viene el viento', () => {
    expect([0, 44, 180, 270, 350].map(windFrom)).toEqual(['N', 'NE', 'S', 'O', 'N']);
  });
  it('avisa de heladas y rachas fuertes', () => {
    const texts = (min: number, gustMax: number) => alertsOf({ min, gustMax }).map((a) => a.text);
    expect(texts(0, 20)).toEqual(['Helada']);
    expect(texts(-2, 50.4)).toEqual(['Helada', 'Viento fuerte, hasta 50 km/h']);
    expect(texts(1, 49)).toEqual([]);
  });
});
