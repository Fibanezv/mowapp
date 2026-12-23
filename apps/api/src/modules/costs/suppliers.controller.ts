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
import { archivedQuery, type SupplierInput, supplierInput, type SupplierView } from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { inUse, mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Supplier, Prisma } from '../../generated/prisma/client.js';

@Controller('suppliers')
export class SuppliersController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Allow('costs.manage')
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<SupplierView[]> {
    const rows = await this.db.supplier.findMany({
      where: { organizationId, archivedAt: archived === 'true' ? { not: null } : null },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return this.views(rows);
  }

  @Allow('costs.manage')
  @Get(':id')
  async read(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SupplierView> {
    return this.view(mustExist(await this.db.supplier.findFirst({ where: { id, organizationId } })));
  }

  @Allow('costs.manage')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(supplierInput)) input: SupplierInput,
  ): Promise<SupplierView> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'supplier.create', null, (tx) =>
      tx.supplier.create({ data: { ...input, organizationId } }),
    );
    return this.view(row);
  }

  @Allow('costs.manage')
  @Patch(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(supplierInput)) input: SupplierInput,
  ): Promise<SupplierView> {
    return this.change(who, id, 'supplier.update', input);
  }

  @Allow('costs.manage')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<SupplierView> {
    return this.change(who, id, 'supplier.archive', { archivedAt: new Date() });
  }

  @Allow('costs.manage')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<SupplierView> {
    return this.change(who, id, 'supplier.restore', { archivedAt: null });
  }

  @Allow('costs.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'supplier.delete', id, async (tx) => {
      await this.lock(tx, who, id);
      const where = { supplierId: id };
      if ((await tx.purchase.count({ where })) || (await tx.expense.count({ where })))
        throw inUse('Este proveedor tiene compras o gastos. Puedes archivarlo.');
      await tx.supplier.delete({ where: { id } });
    });
  }

  private async lock(tx: Prisma.TransactionClient, { organizationId }: Identity, id: string) {
    await tx.$queryRaw`SELECT id FROM suppliers WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
    return mustExist(await tx.supplier.findFirst({ where: { id, organizationId } }));
  }

  private async change(who: Identity, id: string, action: string, data: Prisma.SupplierUpdateInput) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      await this.lock(tx, who, id);
      return tx.supplier.update({ where: { id }, data });
    });
    return this.view(row);
  }

  private async view(row: Supplier) {
    return (await this.views([row]))[0]!;
  }

  private async views(rows: Supplier[]): Promise<SupplierView[]> {
    const where = { supplierId: { in: rows.map((r) => r.id) } };
    const [purchases, expenses] = await Promise.all([
      this.db.purchase.groupBy({
        by: ['supplierId', 'status'],
        where,
        _count: true,
        _sum: { totalCents: true },
      }),
      this.db.expense.groupBy({ by: ['supplierId'], where, _count: true, _sum: { amountCents: true } }),
    ]);
    return rows.map((s) => {
      const mine = purchases.filter((p) => p.supplierId === s.id);
      const spent = expenses.find((e) => e.supplierId === s.id);
      return {
        id: s.id,
        name: s.name,
        taxId: s.taxId,
        email: s.email,
        phone: s.phone,
        address: s.address,
        notes: s.notes,
        archived: s.archivedAt !== null,
        purchases: mine.reduce((sum, p) => sum + p._count, 0),
        expenses: spent?._count ?? 0,
        boughtCents: mine.find((p) => p.status === 'received')?._sum.totalCents ?? 0,
        spentCents: spent?._sum.amountCents ?? 0,
      };
    });
  }
}
