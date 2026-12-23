import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import type { Weather } from '@mowapp/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { DemoTenantGuard, OrgId } from '../../common/tenant.js';

const TTL = 30 * 60_000;

interface OpenMeteo {
  current: {
    temperature_2m: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    cloud_cover: number;
    is_day: number;
  };
  daily: {
    time: string[];
    sunrise: string[];
    sunset: string[];
    temperature_2m_min: number[];
    temperature_2m_max: number[];
    precipitation_sum: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
  };
}

@Controller('weather')
@UseGuards(DemoTenantGuard)
export class WeatherController {
  private readonly cache = new Map<string, { at: number; value: Weather }>();
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get(':plotId')
  async read(
    @OrgId() organizationId: string,
    @Param('plotId', new ParseUUIDPipe()) plotId: string,
  ): Promise<Weather> {
    const plot = await this.db.plot.findFirst({ where: { id: plotId, organizationId } });
    if (!plot?.centroidLat || !plot.centroidLon) throw new NotFoundException();
    // Dos decimales (alrededor de 1 km): suficiente para el tiempo y no revela la parcela exacta.
    const lat = plot.centroidLat.toNumber().toFixed(2);
    const lon = plot.centroidLon.toNumber().toFixed(2);
    const key = `${lat},${lon}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < TTL) return { ...cached.value, plotId };
    try {
      const value = await this.fetch(lat, lon, plotId);
      this.cache.set(key, { at: Date.now(), value });
      return value;
    } catch {
      if (cached) return { ...cached.value, plotId, stale: true };
      throw new ServiceUnavailableException('La previsión no está disponible ahora mismo');
    }
  }

  private async fetch(latitude: string, longitude: string, plotId: string): Promise<Weather> {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude,
      longitude,
      current: 'temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,is_day',
      daily:
        'sunrise,sunset,temperature_2m_min,temperature_2m_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
      timezone: 'Europe/Madrid',
      forecast_days: '7',
    }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const { current, daily } = (await res.json()) as OpenMeteo;
    const at = (list: number[], i: number) => list[i] ?? 0;
    return {
      plotId,
      temperature: current.temperature_2m,
      windKmh: current.wind_speed_10m,
      windDirection: current.wind_direction_10m,
      cloudCover: current.cloud_cover,
      isDay: current.is_day === 1,
      sunrise: daily.sunrise[0] ?? '',
      sunset: daily.sunset[0] ?? '',
      days: daily.time.map((date, i) => ({
        date,
        min: at(daily.temperature_2m_min, i),
        max: at(daily.temperature_2m_max, i),
        rainMm: at(daily.precipitation_sum, i),
        rainChance: at(daily.precipitation_probability_max, i),
        windMax: at(daily.wind_speed_10m_max, i),
      })),
      fetchedAt: new Date().toISOString(),
      stale: false,
    };
  }
}
