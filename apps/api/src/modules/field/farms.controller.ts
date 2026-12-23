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
import { archivedQuery, type FarmInput, farmInput, type FarmView } from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { nameTaken } from '../../common/errors.js';
import { farmInclude, farmView } from '../../common/mappers.js';
import { inUse, mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Controller('farms')
export class FarmsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<FarmView[]> {
    const rows = await this.db.farm.findMany({
      where: { organizationId, archivedAt: archived === 'true' ? { not: null } : null },
      include: farmInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(farmView);
  }

  @Allow('field.edit')
  @Post()
  async create(@Who() who: Identity, @Body(new ZodPipe(farmInput)) data: FarmInput): Promise<FarmView> {
    const row = await this.audit
      .run(who, 'farm.create', null, (tx) =>
        tx.farm.create({ data: { ...data, organizationId: who.organizationId }, include: farmInclude }),
      )
      .catch(nameTaken);
    return farmView(row);
  }

  @Allow('field.edit')
  @Patch(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(farmInput)) data: FarmInput,
  ): Promise<FarmView> {
    return this.change(who, id, 'farm.update', data).catch(nameTaken);
  }

  @Allow('field.edit')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<FarmView> {
    return this.change(who, id, 'farm.archive', { archivedAt: new Date() });
  }

  @Allow('field.edit')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<FarmView> {
    return this.change(who, id, 'farm.restore', { archivedAt: null });
  }

  @Allow('field.edit')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'farm.delete', id, async (tx) => {
      mustExist(await tx.farm.findFirst({ where: { id, organizationId: who.organizationId } }));
      if (await tx.plot.count({ where: { farmId: id } }))
        throw inUse('Esta finca tiene parcelas. Cámbialas de finca o archívala.');
      await tx.farm.delete({ where: { id } });
    });
  }

  private async change(
    who: Identity,
    id: string,
    action: string,
    data: Partial<FarmInput> & { archivedAt?: Date | null },
  ) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      mustExist(await tx.farm.findFirst({ where: { id, organizationId: who.organizationId } }));
      return tx.farm.update({ where: { id }, data, include: farmInclude });
    });
    return farmView(row);
  }
}
