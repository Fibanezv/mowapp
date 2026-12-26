import { Controller, Get, Inject } from '@nestjs/common';
import type { Dashboard, FarmDesign } from '@mowapp/shared';
import { Anyone, OrgId } from '../../common/access.js';
import { plotInclude, plotView, taskInclude, taskView } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';

@Controller('dashboard')
@Anyone()
export class DashboardController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async read(@OrgId() organizationId: string): Promise<Dashboard> {
    const [farms, plots, tasks] = await Promise.all([
      this.db.farm.findMany({
        // Una finca archivada sigue contando mientras le queden parcelas en uso.
        where: { organizationId, OR: [{ archivedAt: null }, { plots: { some: { archivedAt: null } } }] },
        select: { id: true, name: true, design: true },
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
    ]);
    return {
      farms: farms.map((f) => ({ ...f, design: f.design as FarmDesign | null })),
      plots: plots.map(plotView),
      tasks: tasks.map(taskView),
    };
  }
}
