import type { Sky, Weather } from '@mowapp/shared';

/** Días de antes de hoy que se piden para sumar la lluvia. */
const PAST = 7;

const CURRENT = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'cloud_cover',
  'is_day',
  'weather_code',
] as const;
const DAILY = [
  'weather_code',
  'temperature_2m_min',
  'temperature_2m_max',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_gusts_10m_max',
] as const;

export const FORECAST = {
  current: CURRENT.join(),
  hourly: 'soil_temperature_6cm',
  daily: ['sunrise', 'sunset', ...DAILY].join(),
  timezone: 'Europe/Madrid',
  forecast_days: '10',
  forecast_hours: '1',
  past_days: String(PAST),
};

type Series<K extends string> = { time: string[] } & Record<K, (number | null)[]>;
export interface OpenMeteo {
  current: Record<(typeof CURRENT)[number], number>;
  hourly: Series<'soil_temperature_6cm'>;
  daily: Series<(typeof DAILY)[number]> & { sunrise: string[]; sunset: string[] };
}

/** Los códigos de la OMM que usa Open-Meteo. */
export function skyOf(code: number): Sky {
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code <= 48) return 'fog';
  if (code >= 95) return 'storm';
  return (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : 'rain';
}

export function readForecast({ current, hourly, daily }: OpenMeteo, plotId: string): Weather {
  const at = (list: (number | null)[], i: number) => list[i] ?? 0;
  const days = daily.time.map((date, i) => ({
    date,
    sky: skyOf(at(daily.weather_code, i)),
    min: at(daily.temperature_2m_min, i),
    max: at(daily.temperature_2m_max, i),
    rainMm: at(daily.precipitation_sum, i),
    rainChance: at(daily.precipitation_probability_max, i),
    gustMax: at(daily.wind_gusts_10m_max, i),
  }));
  return {
    plotId,
    temperature: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    soilTemperature: hourly.soil_temperature_6cm[0] ?? null,
    sky: skyOf(current.weather_code),
    windKmh: current.wind_speed_10m,
    gustKmh: current.wind_gusts_10m,
    windDirection: current.wind_direction_10m,
    cloudCover: current.cloud_cover,
    isDay: current.is_day === 1,
    sunrise: daily.sunrise[PAST] ?? '',
    sunset: daily.sunset[PAST] ?? '',
    days: days.slice(PAST),
    pastRainMm: daily.precipitation_sum.slice(0, PAST).reduce<number>((sum, n) => sum + (n ?? 0), 0),
    fetchedAt: new Date().toISOString(),
    stale: false,
  };
}
