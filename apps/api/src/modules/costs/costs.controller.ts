import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  type CostRow,
  type CostSummary,
  type GeneralCost,
  type PeriodQuery,
  periodQuery,
} from '@mowapp/shared';
import { Allow, OrgId } from '../../common/access.js';
import { toNumber } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { readCosts } from './costs.js';

/** Los costes de un periodo por parcela y cultivo, y los generales. */
@Controller('costs')
@Allow('costs.manage')
export class CostsController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async read(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(periodQuery)) { from, to }: PeriodQuery,
  ): Promise<CostSummary> {
    const { entries, missing } = await readCosts(this.db, organizationId, {
      ...(from && { gte: new Date(from) }),
      ...(to && { lte: new Date(to) }),
    });
    const rows = new Map<string, CostRow>();
    const general = new Map<GeneralCost, number>();
    for (const e of entries) {
      if (!e.plot) {
        general.set(e.kind, (general.get(e.kind) ?? 0) + e.cents);
        continue;
      }
      const { plot, crop } = e;
      const key = `${plot.id}|${crop?.id ?? ''}`;
      const row = rows.get(key) ?? {
        plotId: plot.id,
        plotName: plot.name,
        farmId: plot.farm?.id ?? null,
        farmName: plot.farm?.name ?? null,
        areaHa: toNumber(plot.areaHa),
        cropId: crop?.id ?? null,
        crop: crop?.name ?? null,
        labourCents: 0,
        inputsCents: 0,
        expensesCents: 0,
      };
      row[e.kind] += e.cents;
      rows.set(key, row);
    }
    return {
      rows: [...rows.values()].sort((a, b) => a.plotName.localeCompare(b.plotName, 'es')),
      general: [...general].map(([kind, cents]) => ({ kind, cents })).sort((a, b) => b.cents - a.cents),
      missing,
    };
  }
}
