import { Controller, Get, Inject } from '@nestjs/common';
import { can, type Dashboard, type LotJourney } from '@mowapp/shared';
import {
  activityInclude,
  activityView,
  isoDate,
  live,
  lotInclude,
  lotView,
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
      this.db.inventoryItem.findMany({
        where: { organizationId, archivedAt: null },
        orderBy: { name: 'asc' },
      }),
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

  /** Los últimos lotes que han entrado, con sus ventas. */
  private async journeys(organizationId: string): Promise<LotJourney[]> {
    const rows = await this.db.lot.findMany({
      where: { organizationId, movements: { some: { ...live, kind: 'entrada' } } },
      include: lotInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 6,
    });
    const sales = await this.db.stockMovement.findMany({
      where: { ...live, lotId: { in: rows.map((l) => l.id) }, orderLineId: { not: null } },
      include: { orderLine: { include: { order: { include: { customer: true } } } } },
      orderBy: [{ performedAt: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(lotView).map((lot) => {
      const origin = lot.origins[0];
      return {
        id: lot.id,
        lot: lot.code,
        item: lot.item,
        unit: lot.unit,
        plotId: origin?.plotId ?? null,
        plotName: origin?.plotName ?? null,
        harvestedAt: origin?.date ?? null,
        entered: lot.entered,
        remaining: lot.quantity,
        sales: sales
          .filter((m) => m.lotId === lot.id)
          .map((m) => ({
            customer: m.orderLine!.order.customer.name,
            quantity: -m.delta.toNumber(),
            date: isoDate(m.performedAt) as string,
          })),
      };
    });
  }
}
