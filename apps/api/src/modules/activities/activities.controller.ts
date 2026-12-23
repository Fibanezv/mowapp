import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { type ActivityQuery, activityQuery, type ActivityView, type Page } from '@mowapp/shared';
import { activityInclude, activityView } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { DemoTenantGuard, OrgId } from '../../common/tenant.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';

@Controller('activities')
@UseGuards(DemoTenantGuard)
export class ActivitiesController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(activityQuery)) query: ActivityQuery,
  ): Promise<Page<ActivityView>> {
    const { page, pageSize, q, kind, plotId, sort } = query;
    const where: Prisma.ActivityWhereInput = {
      organizationId,
      ...(kind && { kind }),
      ...(plotId && { plotId }),
      ...(q && {
        OR: [
          { notes: { contains: q } },
          { plot: { name: { contains: q } } },
          { planting: { cropName: { contains: q } } },
        ],
      }),
    };
    const dir = sort.startsWith('-') ? 'desc' : 'asc';
    const field = sort.replace('-', '');
    const order: Prisma.ActivityOrderByWithRelationInput =
      field === 'plot'
        ? { plot: { name: dir } }
        : field === 'minutes'
          ? { durationMinutes: dir }
          : { performedAt: dir };
    const [rows, total] = await this.db.$transaction([
      this.db.activity.findMany({
        where,
        include: activityInclude,
        orderBy: [order, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.activity.count({ where }),
    ]);
    return { items: rows.map(activityView), total, page, pageSize };
  }
}
