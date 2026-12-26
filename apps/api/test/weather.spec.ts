import { describe, expect, it } from 'vitest';
import { type OpenMeteo, readForecast, skyOf } from '../src/modules/weather/open-meteo.js';

/** Cualquier serie que no se indique vale lo mismo en todos sus días. */
const series = (length: number, time: string[], own: Record<string, unknown>) =>
  new Proxy({ time, ...own } as Record<string, unknown>, {
    get: (all, key) => all[key as string] ?? Array.from({ length }, () => 1),
  });

describe('tiempo', () => {
  const dates = Array.from({ length: 17 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  const sample = {
    current: { temperature_2m: 9, weather_code: 61, is_day: 1 },
    hourly: series(
      24,
      Array.from({ length: 24 }, (_, i) => `2026-12-08T${String(i).padStart(2, '0')}:00`),
      {
        soil_temperature_6cm: [],
      },
    ),
    daily: series(17, dates, {
      precipitation_sum: [2, null, 3, 0, 0, 0, 0, 40, ...Array.from({ length: 9 }, () => 0)],
      sunrise: dates.map((d) => `${d}T08:30`),
    }),
  } as unknown as OpenMeteo;

  it('separa los siete días pasados de la previsión', () => {
    const w = readForecast(sample, 'p');
    expect(w.days).toHaveLength(10);
    expect(w.days[0]).toMatchObject({ date: '2026-12-08', rainMm: 40 });
    expect(w.pastRainMm).toBe(5);
    expect(w.sunrise).toBe('2026-12-08T08:30');
  });
  it('no inventa la temperatura del suelo', () => {
    expect(readForecast(sample, 'p').soilTemperature).toBeNull();
  });
  it('traduce el estado del cielo', () => {
    expect([0, 2, 3, 45, 61, 73, 80, 86, 95].map(skyOf)).toEqual([
      'clear',
      'partly',
      'cloudy',
      'fog',
      'rain',
      'snow',
      'rain',
      'snow',
      'storm',
    ]);
  });
});
