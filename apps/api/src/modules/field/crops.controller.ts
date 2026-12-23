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
import { archivedQuery, type CropInput, cropInput, type CropView } from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { nameTaken } from '../../common/errors.js';
import { countPlantings, cropView } from '../../common/mappers.js';
import { inUse, mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Controller('crops')
export class CropsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<CropView[]> {
    const rows = await this.db.crop.findMany({
      where: { organizationId, archivedAt: archived === 'true' ? { not: null } : null },
      include: countPlantings,
      orderBy: { name: 'asc' },
    });
    return rows.map(cropView);
  }

  @Allow('field.edit')
  @Post()
  async create(@Who() who: Identity, @Body(new ZodPipe(cropInput)) data: CropInput): Promise<CropView> {
    const row = await this.audit
      .run(who, 'crop.create', null, (tx) =>
        tx.crop.create({ data: { ...data, organizationId: who.organizationId }, include: countPlantings }),
      )
      .catch(nameTaken);
    return cropView(row);
  }

  @Allow('field.edit')
  @Patch(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(cropInput)) data: CropInput,
  ): Promise<CropView> {
    return this.change(who, id, 'crop.update', data).catch(nameTaken);
  }

  @Allow('field.edit')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CropView> {
    return this.change(who, id, 'crop.archive', { archivedAt: new Date() });
  }

  @Allow('field.edit')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CropView> {
    return this.change(who, id, 'crop.restore', { archivedAt: null });
  }

  @Allow('field.edit')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'crop.delete', id, async (tx) => {
      mustExist(await tx.crop.findFirst({ where: { id, organizationId: who.organizationId } }));
      if (await tx.planting.count({ where: { cropId: id } }))
        throw inUse('Este cultivo ya se ha usado en alguna parcela. Puedes archivarlo.');
      await tx.crop.delete({ where: { id } });
    });
  }

  private async change(
    who: Identity,
    id: string,
    action: string,
    data: Partial<CropInput> & { archivedAt?: Date | null },
  ) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      mustExist(await tx.crop.findFirst({ where: { id, organizationId: who.organizationId } }));
      return tx.crop.update({ where: { id }, data, include: countPlantings });
    });
    return cropView(row);
  }
}
