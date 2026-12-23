import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  can,
  type Dashboard,
  type ItemCategory,
  type LotJourney,
  type PeriodFigures,
  type PlaceQuery,
  placeQuery,
  type RangeQuery,
  rangeQuery,
} from '@mowapp/shared';
import {
  activityInclude,
  activityView,
  isoDate,
  live,
  lotInclude,
  lotView,
  orderInclude,
  orderView,
  plotInclude,
  plotView,
  taskInclude,
  taskView,
} from '../../common/mappers.js';
import { inPlace } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { Anyone, type Identity, Who } from '../../common/access.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { SOLD } from '../sales/orders.js';
import { today } from '../stock/ledger.js';

const YEAR = 365 * 86_400_000;

@Controller('dashboard')
@Anyone()
export class DashboardController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async read(@Who() who: Identity): Promise<Dashboard> {
    const { organizationId } = who;
    const sales = can(who.role, 'sales.view');
    const since = new Date(Date.now() - YEAR);
    const [farms, plots, tasks, items, lots, figures, owed] = await Promise.all([
      this.db.farm.findMany({
        // Una finca archivada sigue contando mientras le queden parcelas en uso.
        where: { organizationId, OR: [{ archivedAt: null }, { plots: { some: { archivedAt: null } } }] },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.db.plot.findMany({
        where: { organizationId, archivedAt: null },
        include: plotInclude,
        orderBy: { name: 'asc' },
      }),
      this.db.task.findMany({
        // Las pendientes y lo hecho en los dos últimos días.
        where: {
          organizationId,
          OR: [{ status: { not: 'done' } }, { completedAt: { gte: new Date(Date.now() - 2 * 86_400_000) } }],
        },
        include: taskInclude,
        orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { title: 'asc' }],
        take: 200,
      }),
      this.db.inventoryItem.findMany({
        where: { organizationId, archivedAt: null },
        orderBy: { name: 'asc' },
      }),
      this.journeys(who, {}),
      this.figures(who, { gte: since }),
      sales ? this.owed(organizationId) : null,
    ]);
    return {
      farms,
      plots: plots.map(plotView),
      tasks: tasks.map(taskView),
      stock: items.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category as ItemCategory,
        unit: i.unit,
        quantity: i.quantity.toNumber(),
        min: i.minQuantity.toNumber(),
      })),
      lots,
      ...figures,
      owed,
    };
  }

  /** Los últimos lotes de una finca o de una parcela. */
  @Get('lots')
  lots(@Who() who: Identity, @Query(new ZodPipe(placeQuery)) place: PlaceQuery): Promise<LotJourney[]> {
    return this.journeys(who, place);
  }

  /** Labores y ventas entre dos fechas, para ver otro periodo o una campaña. */
  @Get('period')
  period(
    @Who() who: Identity,
    @Query(new ZodPipe(rangeQuery)) { from, to }: RangeQuery,
  ): Promise<PeriodFigures> {
    return this.figures(who, { gte: new Date(from), lte: new Date(to) });
  }

  private async figures(who: Identity, dates: { gte: Date; lte?: Date }): Promise<PeriodFigures> {
    const { organizationId } = who;
    const [activities, orders] = await Promise.all([
      this.db.activity.findMany({
        where: { organizationId, performedAt: dates },
        include: activityInclude,
        orderBy: { performedAt: 'desc' },
      }),
      can(who.role, 'sales.view')
        ? this.db.salesOrder.findMany({
            where: { organizationId, status: { in: SOLD }, date: dates },
            include: orderInclude,
            orderBy: [{ date: 'desc' }, { number: 'desc' }],
          })
        : null,
    ]);
    return { activities: activities.map(activityView(who)), orders: orders?.map(orderView) ?? null };
  }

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

  /** Los últimos lotes que han entrado, con sus ventas. */
  private async journeys(who: Identity, place: PlaceQuery): Promise<LotJourney[]> {
    const { organizationId } = who;
    const from = place.farmId || place.plotId ? { sourceActivity: { is: inPlace(place) } } : {};
    const rows = await this.db.lot.findMany({
      where: { organizationId, movements: { some: { ...live, kind: 'entrada', ...from } } },
      include: lotInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 6,
    });
    const sales = await this.db.stockMovement.findMany({
      where: { ...live, lotId: { in: rows.map((l) => l.id) }, orderId: { not: null } },
      include: { order: { include: { customer: true } } },
      orderBy: [{ performedAt: 'asc' }, { createdAt: 'asc' }],
    });
    /** Lo que se llevó cada pedido del lote, ya sin lo devuelto. */
    const soldFrom = (lotId: string) => {
      const orders = new Map<string, { orderId: string; customer: string; quantity: number; date: string }>();
      for (const m of sales.filter((x) => x.lotId === lotId)) {
        const sale = orders.get(m.orderId!) ?? {
          orderId: m.orderId!,
          customer: m.order!.customer.name,
          quantity: 0,
          date: isoDate(m.performedAt) as string,
        };
        sale.quantity = +(sale.quantity - m.delta.toNumber()).toFixed(3);
        orders.set(sale.orderId, sale);
      }
      return [...orders.values()].filter((s) => s.quantity > 0);
    };
    return rows.map(lotView).map((lot) => {
      const origin = lot.origins[0];
      return {
        id: lot.id,
        lot: lot.code,
        item: lot.item,
        unit: lot.unit,
        plotId: origin?.plotId ?? null,
        plotName: [...new Set(lot.origins.map((o) => o.plotName))].join(', ') || null,
        harvestedAt: origin?.date ?? null,
        entered: lot.entered,
        remaining: lot.quantity,
        sales: can(who.role, 'sales.view') ? soldFrom(lot.id) : null,
      };
    });
  }
}
