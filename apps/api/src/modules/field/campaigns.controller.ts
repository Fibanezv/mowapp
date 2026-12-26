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
} from '@nestjs/common';
import { type CampaignInput, campaignInput, type CampaignView } from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { campaignView, countPlantings, toDate } from '../../common/mappers.js';
import { inUse, mustExist, openCampaign } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';

const columns = (c: CampaignInput) => ({
  name: c.name,
  startDate: toDate(c.startDate),
  endDate: toDate(c.endDate),
  design: c.design,
});

@Controller('campaigns')
export class CampaignsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(@OrgId() organizationId: string): Promise<CampaignView[]> {
    const rows = await this.db.campaign.findMany({
      where: { organizationId },
      include: countPlantings,
      orderBy: [{ startDate: 'desc' }, { name: 'desc' }],
    });
    return rows.map(campaignView);
  }

  @Allow('field.edit')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(campaignInput)) data: CampaignInput,
  ): Promise<CampaignView> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'campaign.create', null, (tx) =>
      tx.campaign.create({ data: { ...columns(data), organizationId }, include: countPlantings }),
    );
    return campaignView(row);
  }

  @Allow('field.edit')
  @Patch(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(campaignInput)) data: CampaignInput,
  ): Promise<CampaignView> {
    const row = await this.audit.run(who, 'campaign.update', id, async (tx) => {
      mustExist(await tx.campaign.findFirst({ where: { id, organizationId: who.organizationId } }));
      await openCampaign(tx, who.organizationId, id);
      return tx.campaign.update({ where: { id }, data: columns(data), include: countPlantings });
    });
    return campaignView(row);
  }

  @Allow('field.edit')
  @Post(':id/close')
  @HttpCode(200)
  close(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CampaignView> {
    return this.setClosed(who, id, 'campaign.close', new Date());
  }

  @Allow('campaign.reopen')
  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CampaignView> {
    return this.setClosed(who, id, 'campaign.reopen', null);
  }

  @Allow('field.edit')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'campaign.delete', id, async (tx) => {
      mustExist(await tx.campaign.findFirst({ where: { id, organizationId: who.organizationId } }));
      await openCampaign(tx, who.organizationId, id);
      if (await tx.planting.count({ where: { campaignId: id } }))
        throw inUse('Esta campaña tiene cultivos anotados. Puedes cerrarla.');
      await tx.campaign.delete({ where: { id } });
    });
  }

  private async setClosed(who: Identity, id: string, action: string, closedAt: Date | null) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      mustExist(await tx.campaign.findFirst({ where: { id, organizationId: who.organizationId } }));
      return tx.campaign.update({ where: { id }, data: { closedAt }, include: countPlantings });
    });
    return campaignView(row);
  }
}
