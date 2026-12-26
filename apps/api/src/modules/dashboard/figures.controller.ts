import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  type ActivityKind,
  can,
  type CostFigure,
  type Figures,
  type RangeQuery,
  rangeQuery,
  type SalesFigure,
} from '@mowapp/shared';
import { Anyone, type Identity, Who } from '../../common/access.js';
import { isoDate, live } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { readCosts } from '../costs/costs.js';
import { SOLD } from '../sales/orders.js';
import { today } from '../stock/ledger.js';

const monthOf = (date: Date) => (isoDate(date) as string).slice(0, 7);

/** La unidad se escribe a mano. Las que no son de peso, como cajas o manojos, no se pueden sumar con ellas. */
const KILOS = new Map([
  ['g', 0.001],
  ['kg', 1],
  ['t', 1000],
]);

/** Reparte unos céntimos según unos pesos, sin que se pierda ninguno. */
function split(cents: number, weights: number[]): number[] {
  let left = cents;
  let rest = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => {
    const part = rest > 0 ? Math.round((left * w) / rest) : 0;
    left -= part;
    rest -= w;
    return part;
  });
}

/** Suma las filas que solo se distinguen en sus cantidades. */
function group<T extends { month: string; plotId: string | null; cropId: string | null; kind?: string }>(
  rows: T[],
  add: (sum: T, row: T) => void,
) {
  const groups = new Map<string, T>();
  for (const row of rows) {
    const key = `${row.month} ${row.plotId} ${row.cropId} ${row.kind}`;
    const sum = groups.get(key);
    if (sum) add(sum, row);
    else groups.set(key, { ...row });
  }
  return [...groups.values()];
}

/** Horas, riego, cosecha, ventas y costes por mes, parcela y cultivo. Con esto cada pantalla suma lo que enseña. */
@Controller('figures')
@Anyone()
export class FiguresController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async read(
    @Who() who: Identity,
    @Query(new ZodPipe(rangeQuery)) { from, to }: RangeQuery,
  ): Promise<Figures> {
    const { organizationId } = who;
    const dates = { gte: new Date(from), lte: new Date(to) };
    const sees = can(who.role, 'sales.view');
    const [work, sales, costs, owed] = await Promise.all([
      this.work(organizationId, dates),
      sees ? this.sales(organizationId, dates) : null,
      can(who.role, 'costs.manage') ? this.costs(organizationId, dates) : null,
      sees ? this.owed(organizationId) : null,
    ]);
    return { work, sales, costs, owed };
  }

  private async work(organizationId: string, performedAt: { gte: Date; lte: Date }) {
    const rows = await this.db.activity.findMany({
      where: { organizationId, performedAt },
      select: {
        kind: true,
        quantity: true,
        quantityUnit: true,
        performedAt: true,
        durationMinutes: true,
        people: true,
        waterLiters: true,
        plotId: true,
        plot: { select: { farmId: true } },
        planting: { select: { cropId: true } },
      },
    });
    return group(
      rows.map((a) => ({
        month: monthOf(a.performedAt),
        plotId: a.plotId,
        farmId: a.plot.farmId,
        cropId: a.planting?.cropId ?? null,
        kind: a.kind as ActivityKind,
        count: 1,
        minutes: (a.durationMinutes ?? 0) * (a.people ?? 1),
        liters: a.waterLiters?.toNumber() ?? 0,
        harvestKg:
          a.kind === 'cosecha'
            ? (a.quantity?.toNumber() ?? 0) * (KILOS.get(a.quantityUnit?.trim().toLowerCase() ?? '') ?? 0)
            : 0,
      })),
      (sum, row) => {
        sum.count += row.count;
        sum.minutes += row.minutes;
        sum.liters += row.liters;
        sum.harvestKg += row.harvestKg;
      },
    );
  }

  private async costs(organizationId: string, dates: { gte: Date; lte: Date }): Promise<CostFigure[]> {
    const { entries } = await readCosts(this.db, organizationId, dates);
    return group(
      entries.map((e) => ({
        month: monthOf(e.date),
        plotId: e.plot?.id ?? null,
        farmId: e.plot?.farm?.id ?? null,
        cropId: (e.plot && e.crop?.id) ?? null,
        kind: (e.kind === 'labourCents'
          ? 'labour'
          : e.kind === 'inputsCents'
            ? 'inputs'
            : 'expenses') as CostFigure['kind'],
        cents: e.cents,
      })),
      (sum, row) => {
        sum.cents += row.cents;
      },
    );
  }

  /**
   * Una venta es de la parcela y el cultivo de los que se cosechó el lote vendido. Si el lote salió de varias, se reparte
   * por lo que entró de cada una. Lo que no tiene lote, o su lote no viene de una cosecha, es de la parcela que se
   * indique en el pedido y del cultivo del artículo; si no se indica, de ninguna.
   */
  private async sales(organizationId: string, date: { gte: Date; lte: Date }): Promise<SalesFigure[]> {
    const orders = await this.db.salesOrder.findMany({
      where: { organizationId, status: { in: SOLD }, date },
      select: {
        date: true,
        totalCents: true,
        paidCents: true,
        lines: {
          select: {
            totalCents: true,
            lotId: true,
            plotId: true,
            plot: { select: { farmId: true } },
            item: { select: { cropId: true } },
            returns: { where: { return: { cancelledAt: null } }, select: { amountCents: true } },
          },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        },
      },
    });
    const lotIds = new Set(orders.flatMap((o) => o.lines.flatMap((l) => l.lotId ?? [])));
    const origins = await this.origins([...lotIds]);
    const rows = orders.flatMap((o) => {
      const month = monthOf(o.date);
      const parts = o.lines.flatMap((l) => {
        const net = l.totalCents - l.returns.reduce((s, r) => s + r.amountCents, 0);
        const from = (l.lotId && origins.get(l.lotId)) || [
          {
            plotId: l.plotId,
            farmId: l.plot?.farmId ?? null,
            cropId: l.item?.cropId ?? null,
            entered: 1,
          },
        ];
        const cents = split(
          net,
          from.map((p) => p.entered),
        );
        return from.map(({ plotId, farmId, cropId }, i) => ({ plotId, farmId, cropId, cents: cents[i]! }));
      });
      // Un cobro es del pedido entero. Si se ha cobrado de más, lo que sobra no es venta.
      const paid = split(
        Math.min(o.paidCents, o.totalCents),
        parts.map((p) => p.cents),
      );
      return parts.map(({ plotId, farmId, cropId, cents }, i) => ({
        month,
        plotId,
        farmId,
        cropId,
        paidCents: paid[i]!,
        pendingCents: cents - paid[i]!,
      }));
    });
    return group(rows, (sum, row) => {
      sum.paidCents += row.paidCents;
      sum.pendingCents += row.pendingCents;
    });
  }

  /** Parcelas de las que salió cada lote y cuánto entró de cada una. */
  private async origins(lotIds: string[]) {
    const entries = await this.db.stockMovement.findMany({
      where: { ...live, kind: 'entrada', lotId: { in: lotIds }, sourceActivityId: { not: null } },
      select: {
        lotId: true,
        delta: true,
        sourceActivity: {
          select: {
            plotId: true,
            plot: { select: { farmId: true } },
            planting: { select: { cropId: true } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });
    const lots = new Map<
      string,
      { plotId: string; farmId: string | null; cropId: string | null; entered: number }[]
    >();
    for (const { lotId, delta, sourceActivity } of entries) {
      const { plotId, plot, planting } = sourceActivity!;
      lots.set(lotId!, [
        ...(lots.get(lotId!) ?? []),
        { plotId, farmId: plot.farmId, cropId: planting?.cropId ?? null, entered: delta.toNumber() },
      ]);
    }
    return lots;
  }

  /** Lo que falta por cobrar de todos los pedidos, también los más antiguos. */
  private async owed(organizationId: string) {
    const pending = async (where: Prisma.SalesOrderWhereInput) => {
      const { _sum } = await this.db.salesOrder.aggregate({
        where: {
          organizationId,
          status: { in: SOLD },
          totalCents: { gt: this.db.salesOrder.fields.paidCents },
          ...where,
        },
        _sum: { totalCents: true, paidCents: true },
      });
      return (_sum.totalCents ?? 0) - (_sum.paidCents ?? 0);
    };
    const [pendingCents, overdueCents] = await Promise.all([
      pending({}),
      pending({ dueAt: { lt: today() } }),
    ]);
    return { pendingCents, overdueCents };
  }
}
