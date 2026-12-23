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
  type PlantingInput,
  plantingInput,
  type PlantingQuery,
  plantingQuery,
  type PlantingView,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { plantingInclude, plantingView, toDate } from '../../common/mappers.js';
import { inUse, mustExist, openCampaign, pickCrop, pickPlot } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Planting, Prisma } from '../../generated/prisma/client.js';

const used = async (tx: Prisma.TransactionClient, plantingId: string) =>
  (await tx.activity.count({ where: { plantingId } })) || (await tx.expense.count({ where: { plantingId } }));

@Controller('plantings')
export class PlantingsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(plantingQuery)) query: PlantingQuery,
  ): Promise<PlantingView[]> {
    const where = Object.fromEntries(Object.entries(query).filter(([, v]) => v));
    const rows = await this.db.planting.findMany({
      where: { ...where, organizationId },
      include: plantingInclude,
      orderBy: [{ plantedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(plantingView);
  }

  @Allow('field.edit')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(plantingInput)) input: PlantingInput,
  ): Promise<PlantingView> {
    const row = await this.audit.run(who, 'planting.create', null, async (tx) => {
      const data = await this.columns(tx, who.organizationId, input);
      return tx.planting.create({
        data: { ...data, organizationId: who.organizationId },
        include: plantingInclude,
      });
    });
    return plantingView(row);
  }

  @Allow('field.edit')
  @Patch(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(plantingInput)) input: PlantingInput,
  ): Promise<PlantingView> {
    const row = await this.audit.run(who, 'planting.update', id, async (tx) => {
      const before = await this.editable(tx, who, id);
      if (before.plotId !== input.plotId && (await used(tx, id)))
        throw inUse('Este cultivo ya tiene labores o gastos y no se puede cambiar de parcela');
      const data = await this.columns(tx, who.organizationId, input, before);
      return tx.planting.update({ where: { id }, data, include: plantingInclude });
    });
    return plantingView(row);
  }

  @Allow('field.edit')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'planting.delete', id, async (tx) => {
      await this.editable(tx, who, id);
      if (await used(tx, id))
        throw inUse('Este cultivo ya tiene labores o gastos. Puedes darlo por terminado.');
      await tx.planting.delete({ where: { id } });
    });
  }

  private async editable(tx: Prisma.TransactionClient, who: Identity, id: string) {
    const { organizationId } = who;
    const row = mustExist(await tx.planting.findFirst({ where: { id, organizationId } }));
    await openCampaign(tx, organizationId, row.campaignId);
    return row;
  }

  private async columns(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: PlantingInput,
    before?: Planting,
  ) {
    await pickPlot(tx, organizationId, input.plotId, before?.plotId);
    const crop = await pickCrop(tx, organizationId, input.cropId, before?.cropId);
    // Un cultivo permanente dura muchas campañas: no pertenece a ninguna.
    const campaignId = crop.permanent ? null : input.campaignId;
    if (campaignId !== before?.campaignId) await openCampaign(tx, organizationId, campaignId);
    return {
      ...input,
      campaignId,
      plantedAt: toDate(input.plantedAt),
      finishedAt: toDate(input.finishedAt),
    };
  }
}
