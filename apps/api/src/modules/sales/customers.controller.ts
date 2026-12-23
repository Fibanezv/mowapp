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
import { archivedQuery, type CustomerInput, customerInput, type CustomerView } from '@mowapp/shared';
import { Allow, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { inUse, mustExist } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Customer, Prisma } from '../../generated/prisma/client.js';
import { SOLD } from './orders.js';

@Controller('customers')
export class CustomersController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Allow('sales.view')
  @Get()
  async list(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(archivedQuery)) { archived }: { archived: 'true' | 'false' },
  ): Promise<CustomerView[]> {
    const rows = await this.db.customer.findMany({
      where: { organizationId, archivedAt: archived === 'true' ? { not: null } : null },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return this.views(rows);
  }

  @Allow('sales.view')
  @Get(':id')
  async read(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<CustomerView> {
    return this.view(mustExist(await this.db.customer.findFirst({ where: { id, organizationId } })));
  }

  @Allow('sales.manage')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(customerInput)) input: CustomerInput,
  ): Promise<CustomerView> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'customer.create', null, (tx) =>
      tx.customer.create({ data: { ...input, organizationId } }),
    );
    return this.view(row);
  }

  @Allow('sales.manage')
  @Patch(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(customerInput)) input: CustomerInput,
  ): Promise<CustomerView> {
    return this.change(who, id, 'customer.update', input);
  }

  @Allow('sales.manage')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CustomerView> {
    return this.change(who, id, 'customer.archive', { archivedAt: new Date() });
  }

  @Allow('sales.manage')
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<CustomerView> {
    return this.change(who, id, 'customer.restore', { archivedAt: null });
  }

  @Allow('sales.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'customer.delete', id, async (tx) => {
      await this.lock(tx, who, id);
      if (await tx.salesOrder.count({ where: { customerId: id } }))
        throw inUse('Este cliente tiene pedidos. Puedes archivarlo.');
      await tx.customer.delete({ where: { id } });
    });
  }

  private async lock(tx: Prisma.TransactionClient, { organizationId }: Identity, id: string) {
    await tx.$queryRaw`SELECT id FROM customers WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
    return mustExist(await tx.customer.findFirst({ where: { id, organizationId } }));
  }

  private async change(who: Identity, id: string, action: string, data: Prisma.CustomerUpdateInput) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      await this.lock(tx, who, id);
      return tx.customer.update({ where: { id }, data });
    });
    return this.view(row);
  }

  private async view(row: Customer) {
    return (await this.views([row]))[0]!;
  }

  /** El saldo sale de sus pedidos: no se guarda aparte. */
  private async views(rows: Customer[]): Promise<CustomerView[]> {
    const groups = await this.db.salesOrder.groupBy({
      by: ['customerId', 'status'],
      where: { customerId: { in: rows.map((r) => r.id) } },
      _count: true,
      _sum: { totalCents: true, paidCents: true },
    });
    return rows.map((c) => {
      const mine = groups.filter((g) => g.customerId === c.id);
      const sold = mine.filter((g) => (SOLD as string[]).includes(g.status));
      return {
        id: c.id,
        name: c.name,
        taxId: c.taxId,
        email: c.email,
        phone: c.phone,
        address: c.address,
        deliveryAddress: c.deliveryAddress,
        notes: c.notes,
        archived: c.archivedAt !== null,
        orders: mine.reduce((sum, g) => sum + g._count, 0),
        soldCents: sold.reduce((sum, g) => sum + (g._sum.totalCents ?? 0), 0),
        paidCents: sold.reduce((sum, g) => sum + (g._sum.paidCents ?? 0), 0),
      };
    });
  }
}
