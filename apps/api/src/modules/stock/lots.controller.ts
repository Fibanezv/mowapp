import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { type LotInput, lotInput, type LotQuery, lotQuery, type LotView, type Page } from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { codeTaken } from '../../common/errors.js';
import { live, lotInclude, lotView, toDate } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';

/** Los lotes se crean al entrar el producto. Su recorrido son los movimientos con `lotId`. */
@Controller('lots')
export class LotsController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(lotQuery)) { page, pageSize, q, itemId, activityId, state }: LotQuery,
  ): Promise<Page<LotView>> {
    const where: Prisma.LotWhereInput = {
      organizationId,
      ...(itemId && { itemId }),
      ...(activityId && { movements: { some: { ...live, sourceActivityId: activityId, delta: { gt: 0 } } } }),
      ...(state === 'stock' && { quantity: { gt: 0 } }),
      ...(q && { OR: [{ code: { contains: q } }, { item: { name: { contains: q } } }] }),
    };
    const [rows, total] = await this.db.$transaction([
      this.db.lot.findMany({
        where,
        include: lotInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.lot.count({ where }),
    ]);
    return { items: rows.map(lotView), total, page, pageSize };
  }

  @Anyone()
  @Get(':id')
  async read(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<LotView> {
    const row = await this.db.lot.findFirst({ where: { id, organizationId }, include: lotInclude });
    return lotView(mustExist(row));
  }

  @Allow('stock.manage')
  @Patch(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(lotInput)) input: LotInput,
  ): Promise<LotView> {
    const row = await this.audit
      .run(who, 'lot.update', id, async (tx) => {
        mustExist(await tx.lot.findFirst({ where: { id, organizationId: who.organizationId } }));
        const data = { ...input, expiresAt: toDate(input.expiresAt) };
        return tx.lot.update({ where: { id }, data, include: lotInclude });
      })
      .catch(codeTaken);
    return lotView(row);
  }
}
