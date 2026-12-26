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
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type RangeQuery,
  rangeQuery,
  type SupplierFigures,
  type SupplierInput,
  supplierInput,
  type SupplierView,
} from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { isoDate } from '../../common/mappers.js';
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

  /** Compras recibidas y gastos de cada proveedor por mes, y qué se le ha comprado. */
  @Allow('costs.manage')
  @Get('figures')
  async figures(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(rangeQuery)) { from, to }: RangeQuery,
  ): Promise<SupplierFigures> {
    const date = { gte: new Date(from), lte: new Date(to) };
    const supplier = { select: { name: true } } as const;
    const [purchases, expenses] = await Promise.all([
      this.db.purchase.findMany({
        where: { organizationId, date, status: 'received' },
        include: {
          supplier,
          lines: {
            include: { item: { select: { name: true } } },
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
          },
        },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      }),
      this.db.expense.findMany({
        where: { organizationId, date, supplierId: { not: null } },
        include: { supplier },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const months = new Map<string, SupplierFigures['months'][number]>();
    const things = new Map<string, SupplierFigures['things'][number]>();
    const sum = (day: Date, supplierId: string, name: string) => {
      const month = isoDate(day)!.slice(0, 7);
      const key = `${month} ${supplierId}`;
      const row = months.get(key) ?? {
        month,
        supplierId,
        supplier: name,
        purchases: 0,
        boughtCents: 0,
        expenses: 0,
        spentCents: 0,
      };
      months.set(key, row);
      return row;
    };
    const add = (thing: SupplierFigures['things'][number]) => {
      const key = [thing.month, thing.supplierId, thing.kind, thing.itemId, thing.name, thing.unit].join('|');
      const own = things.get(key);
      if (!own) return void things.set(key, thing);
      own.quantity = +(own.quantity + thing.quantity).toFixed(3);
      own.cents += thing.cents;
    };
    for (const p of purchases) {
      const row = sum(p.date, p.supplierId, p.supplier.name);
      row.purchases++;
      row.boughtCents += p.totalCents;
      for (const l of p.lines)
        add({
          month: row.month,
          supplierId: p.supplierId,
          kind: 'compra',
          itemId: l.inventoryItemId,
          name: l.item?.name ?? l.description,
          unit: l.unit,
          quantity: l.quantity.toNumber(),
          cents: l.totalCents,
        });
    }
    for (const e of expenses) {
      const row = sum(e.date, e.supplierId!, e.supplier!.name);
      row.expenses++;
      row.spentCents += e.amountCents;
      add({
        month: row.month,
        supplierId: e.supplierId!,
        kind: 'gasto',
        itemId: null,
        name: EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory],
        unit: null,
        quantity: 1,
        cents: e.amountCents,
      });
    }
    return { months: [...months.values()], things: [...things.values()] };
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
