import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Weather } from '@mowapp/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { Anyone, OrgId } from '../../common/access.js';
import { FORECAST, type OpenMeteo, readForecast } from './open-meteo.js';

const TTL = 30 * 60_000;

@Controller('weather')
@Anyone()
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
    url.search = new URLSearchParams({ latitude, longitude, ...FORECAST }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    return readForecast((await res.json()) as OpenMeteo, plotId);
  }
}
