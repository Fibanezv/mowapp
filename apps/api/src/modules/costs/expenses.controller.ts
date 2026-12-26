import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type ExpenseInput,
  expenseInput,
  type ExpenseQuery,
  expenseQuery,
  type ExpenseView,
  type Page,
} from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import { expenseInclude, expenseView } from '../../common/mappers.js';
import { inPlace, mustExist, openCampaign, pickPlanting, pickPlot } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { pickSupplier } from './purchases.js';

type Tx = Prisma.TransactionClient;

/** Orden de bloqueo: gasto, campaña y proveedor. */
@Controller('expenses')
@Allow('costs.manage')
export class ExpensesController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(expenseQuery)) query: ExpenseQuery,
  ): Promise<Page<ExpenseView>> {
    const { page, pageSize, q, category, plotId, farmId, cropId, supplierId, from, to, sort } = query;
    const where: Prisma.ExpenseWhereInput = {
      organizationId,
      ...(category && { category }),
      ...inPlace({ farmId, cropId }),
      ...(plotId && { plotId: plotId === 'none' ? null : plotId }),
      ...(supplierId && { supplierId }),
      ...((from || to) && {
        date: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
      }),
      ...(q && {
        OR: [
          { concept: { contains: q } },
          { notes: { contains: q } },
          { supplier: { name: { contains: q } } },
          { plot: { name: { contains: q } } },
          { planting: { crop: { name: { contains: q } } } },
        ],
      }),
    };
    const dir = sort.startsWith('-') ? 'desc' : 'asc';
    const [rows, total] = await this.db.$transaction([
      this.db.expense.findMany({
        where,
        include: expenseInclude,
        orderBy: [
          sort.endsWith('amount') ? { amountCents: dir } : { date: dir },
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.expense.count({ where }),
    ]);
    return { items: rows.map(expenseView), total, page, pageSize };
  }

  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(expenseInput)) input: ExpenseInput,
  ): Promise<ExpenseView> {
    const { organizationId, userId } = who;
    const row = await this.audit.run(who, 'expense.create', null, async (tx) => {
      const data = await this.columns(tx, organizationId, input);
      return tx.expense.create({
        data: { ...data, organizationId, createdById: userId },
        include: expenseInclude,
      });
    });
    return expenseView(row);
  }

  @Put(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(expenseInput)) input: ExpenseInput,
  ): Promise<ExpenseView> {
    const row = await this.audit.run(who, 'expense.update', id, async (tx) => {
      const before = await this.editable(tx, who, id);
      const data = await this.columns(tx, who.organizationId, input, before);
      return tx.expense.update({ where: { id }, data, include: expenseInclude });
    });
    return expenseView(row);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'expense.delete', id, async (tx) => {
      await this.editable(tx, who, id);
      await tx.expense.delete({ where: { id } });
    });
  }

  /** Bloquea el gasto y comprueba que su campaña sigue abierta. */
  private async editable(tx: Tx, { organizationId }: Identity, id: string) {
    await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
    const row = mustExist(
      await tx.expense.findFirst({ where: { id, organizationId }, include: { planting: true } }),
    );
    await openCampaign(tx, organizationId, row.planting?.campaignId ?? null);
    return row;
  }

  private async columns(
    tx: Tx,
    organizationId: string,
    { amount, date, plotId, plantingId, supplierId, ...data }: ExpenseInput,
    before?: { plotId: string | null; supplierId: string | null },
  ) {
    await pickPlot(tx, organizationId, plotId, before?.plotId);
    if (plantingId) {
      if (!plotId) throw fieldError('plotId', 'Elige la parcela de este cultivo');
      await pickPlanting(tx, organizationId, plotId, plantingId);
    }
    if (supplierId) await pickSupplier(tx, organizationId, supplierId, before?.supplierId);
    return {
      ...data,
      plotId,
      plantingId,
      supplierId,
      date: new Date(date),
      amountCents: Math.round(amount * 100),
    };
  }
}
