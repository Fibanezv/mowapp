import { Controller, Get, Inject } from '@nestjs/common';
import { can, type Dashboard, type LotJourney } from '@mowapp/shared';
import {
  activityInclude,
  activityView,
  isoDate,
  plotInclude,
  plotView,
  taskInclude,
  taskView,
} from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { Anyone, type Identity, Who } from '../../common/access.js';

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
    const [plots, tasks, activities, items, orders, lots] = await Promise.all([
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
      this.db.activity.findMany({
        where: { organizationId, performedAt: { gte: since } },
        include: activityInclude,
        orderBy: { performedAt: 'desc' },
      }),
      this.db.inventoryItem.findMany({ where: { organizationId }, orderBy: { name: 'asc' } }),
      this.db.salesOrder.findMany({
        where: { organizationId, createdAt: { gte: since } },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.journeys(organizationId),
    ]);
    return {
      plots: plots.map(plotView),
      tasks: tasks.map(taskView),
      activities: activities.map(activityView(who)),
      stock: items.map((i) => ({
        id: i.id,
        name: i.name,
        unit: i.unit,
        quantity: i.quantity.toNumber(),
        min: i.minQuantity.toNumber(),
      })),
      lots: sales ? lots : lots.map((l) => ({ ...l, sales: null })),
      orders: !sales
        ? null
        : orders.map((o) => ({
            id: o.id,
            customer: o.customer.name,
            date: isoDate(o.createdAt) as string,
            totalCents: o.totalCents,
            paidCents: o.paidCents,
          })),
    };
  }

  private async journeys(organizationId: string): Promise<LotJourney[]> {
    const movements = await this.db.stockMovement.findMany({
      where: { organizationId, lotCode: { not: null } },
      include: {
        item: true,
        sourceActivity: { include: { plot: true } },
        orderLine: { include: { order: { include: { customer: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const lots = new Map<string, LotJourney>();
    for (const m of movements) {
      const key = `${m.itemId}:${m.lotCode}`;
      const lot = lots.get(key) ?? {
        lot: m.lotCode as string,
        item: m.item.name,
        unit: m.item.unit,
        plotId: null,
        plotName: null,
        harvestedAt: null,
        entered: 0,
        remaining: 0,
        sales: [],
      };
      const delta = m.delta.toNumber();
      if (delta > 0) lot.entered += delta;
      lot.remaining = +(lot.remaining + delta).toFixed(3);
      if (m.sourceActivity) {
        lot.plotId = m.sourceActivity.plotId;
        lot.plotName = m.sourceActivity.plot.name;
        lot.harvestedAt = isoDate(m.sourceActivity.performedAt);
      }
      if (m.orderLine)
        lot.sales?.push({
          customer: m.orderLine.order.customer.name,
          quantity: -delta,
          date: isoDate(m.createdAt) as string,
        });
      lots.set(key, lot);
    }
    return [...lots.values()].reverse().slice(0, 6);
  }
}
