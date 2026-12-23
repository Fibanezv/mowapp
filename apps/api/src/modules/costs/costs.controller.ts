import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  type CostRow,
  type CostSummary,
  type ExpenseCategory,
  type GeneralCost,
  type PeriodQuery,
  periodQuery,
} from '@mowapp/shared';
import { Allow, OrgId } from '../../common/access.js';
import { labourCents, live, spentCents, toNumber, unpaidHours, usedIn } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';

const plot = { select: { name: true, areaHa: true, farm: { select: { id: true, name: true } } } } as const;
const planting = { select: { crop: { select: { name: true } } } } as const;

/**
 * Lo que ha costado un periodo. Un producto cuenta cuando se gasta, no cuando se compra; de las compras
 * solo se suman los conceptos que no entran en el almacén. Lo vendido no aparece: no es un coste del campo.
 */
@Controller('costs')
@Allow('costs.manage')
export class CostsController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async read(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(periodQuery)) { from, to }: PeriodQuery,
  ): Promise<CostSummary> {
    const dates =
      from || to ? { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) } : {};
    const [activities, expenses, loose, purchased] = await Promise.all([
      this.db.activity.findMany({
        where: { organizationId, performedAt: dates },
        include: { plot, planting, movements: { where: live, include: { item: true } } },
      }),
      this.db.expense.findMany({ where: { organizationId, date: dates }, include: { plot, planting } }),
      this.db.stockMovement.findMany({
        where: {
          organizationId,
          performedAt: dates,
          kind: { in: ['salida', 'ajuste'] },
          delta: { lt: 0 },
          sourceActivityId: null,
          orderId: null,
          ...live,
        },
        include: { item: true },
      }),
      this.db.purchaseLine.aggregate({
        where: {
          inventoryItemId: null,
          purchase: { organizationId, status: 'received', receivedAt: dates },
        },
        _sum: { totalCents: true },
      }),
    ]);

    const rows = new Map<string, CostRow>();
    const rowOf = (
      plotId: string,
      p: { name: string; areaHa: Prisma.Decimal | null; farm: { id: string; name: string } | null },
      crop: string | null,
    ) => {
      const key = `${plotId}|${crop ?? ''}`;
      const row = rows.get(key) ?? {
        plotId,
        plotName: p.name,
        farmId: p.farm?.id ?? null,
        farmName: p.farm?.name ?? null,
        areaHa: toNumber(p.areaHa),
        crop,
        labourCents: 0,
        inputsCents: 0,
        expensesCents: 0,
      };
      rows.set(key, row);
      return row;
    };
    const general = new Map<GeneralCost, number>();
    const addGeneral = (kind: GeneralCost, cents: number) =>
      general.set(kind, (general.get(kind) ?? 0) + cents);

    const used: { item: { id: string; name: string; category: string }; unitCost: Prisma.Decimal | null }[] =
      [];
    for (const a of activities) {
      const inputs = usedIn(a.movements);
      used.push(...inputs);
      const [labour, spent] = [labourCents(a), spentCents(inputs)];
      if (!labour && !spent) continue;
      const row = rowOf(a.plotId, a.plot, a.planting?.crop.name ?? null);
      row.labourCents += labour;
      row.inputsCents += spent;
    }
    for (const e of expenses)
      if (e.plotId && e.plot)
        rowOf(e.plotId, e.plot, e.planting?.crop.name ?? null).expensesCents += e.amountCents;
      else addGeneral(e.category as ExpenseCategory, e.amountCents);
    used.push(...loose);
    addGeneral('almacen', spentCents(loose));
    addGeneral('compras', purchased._sum.totalCents ?? 0);

    // La cosecha no se compra: que no tenga coste es lo normal.
    const unpriced = used.filter((m) => !m.unitCost && m.item.category !== 'cosecha');
    const items = new Map(unpriced.map(({ item }) => [item.id, { id: item.id, name: item.name }]));
    return {
      rows: [...rows.values()].sort((a, b) => a.plotName.localeCompare(b.plotName, 'es')),
      general: [...general]
        .filter(([, cents]) => cents)
        .map(([kind, cents]) => ({ kind, cents }))
        .sort((a, b) => b.cents - a.cents),
      missing: { activities: activities.filter(unpaidHours).length, items: [...items.values()] },
    };
  }
}
