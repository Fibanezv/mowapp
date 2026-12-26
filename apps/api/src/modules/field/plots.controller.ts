import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  archivedQuery,
  type PlotInput,
  plotInput,
  type PlotView,
  ringArea,
  ringCenter,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { plotInclude, plotView } from '../../common/mappers.js';
import { inUse, mustExist, pickFarm } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { Prisma } from '../../generated/prisma/client.js';

/** La superficie y el centro se calculan aquí: no se aceptan del navegador. */
function columns({ ring, location, ...data }: PlotInput) {
  const center = ring.length ? ringCenter(ring) : null;
  return {
    ...data,
    locationName: location,
    areaHa: data.declaredAreaHa ?? (ring.length ? ringArea(ring).toFixed(4) : null),
    polygon: ring.length ? { type: 'Polygon', coordinates: [[...ring, ring[0]!]] } : Prisma.DbNull,
    centroidLon: center && center[0].toFixed(6),
    centroidLat: center && center[1].toFixed(6),
  };
}

@Controller('plots')
export class PlotsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<PlotView[]> {
    const rows = await this.db.plot.findMany({
      where: { organizationId, archivedAt: archived === 'true' ? { not: null } : null },
      include: plotInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(plotView);
  }

  @Allow('field.edit')
  @Post()
  async create(@Who() who: Identity, @Body(new ZodPipe(plotInput)) data: PlotInput): Promise<PlotView> {
    const { organizationId } = who;
    const plot = await this.audit.run(who, 'plot.create', null, async (tx) => {
      await pickFarm(tx, organizationId, data.farmId);
      return tx.plot.create({ data: { ...columns(data), organizationId }, include: plotInclude });
    });
    return plotView(plot);
  }

  @Allow('field.edit')
  @Patch(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(plotInput)) data: PlotInput,
  ): Promise<PlotView> {
    const { organizationId } = who;
    const plot = await this.audit.run(who, 'plot.update', id, async (tx) => {
      const before = mustExist(await tx.plot.findFirst({ where: { id, organizationId } }));
      await pickFarm(tx, organizationId, data.farmId, before.farmId);
      return tx.plot.update({ where: { id }, data: columns(data), include: plotInclude });
    });
    return plotView(plot);
  }

  @Allow('field.edit')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<PlotView> {
    return this.setArchived(who, id, 'plot.archive', new Date());
  }

  @Allow('field.edit')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<PlotView> {
    return this.setArchived(who, id, 'plot.restore', null);
  }

  @Allow('field.edit')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'plot.delete', id, async (tx) => {
      const { _count: used } = mustExist(
        await tx.plot.findFirst({
          where: { id, organizationId: who.organizationId },
          include: {
            _count: {
              select: { plantings: true, tasks: true, activities: true, expenses: true, orderLines: true },
            },
          },
        }),
      );
      if (Object.values(used).some(Boolean))
        throw inUse('Esta parcela tiene cultivos, tareas, labores, gastos o ventas. Puedes archivarla.');
      await tx.plot.delete({ where: { id } });
    });
  }

  private async setArchived(who: Identity, id: string, action: string, archivedAt: Date | null) {
    const plot = await this.audit.run(who, action, id, async (tx) => {
      mustExist(await tx.plot.findFirst({ where: { id, organizationId: who.organizationId } }));
      return tx.plot.update({ where: { id }, data: { archivedAt }, include: plotInclude });
    });
    return plotView(plot);
  }
}
