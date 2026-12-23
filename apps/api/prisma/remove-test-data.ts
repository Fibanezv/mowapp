import { createPrisma } from '../src/common/prisma.service.js';
import { databaseUrl, isProduction } from '../src/env.js';

/** Quita de la base local lo que las pruebas de navegador no pueden borrar: personas y todo lo que tiene historial. */
const { hostname } = new URL(databaseUrl());
if (isProduction() || !['127.0.0.1', 'localhost', 'mysql'].includes(hostname))
  throw new Error('Solo funciona con una base local');

const db = createPrisma();
const people = await db.user.findMany({
  where: { email: { startsWith: 'e2e-', endsWith: '@ejemplo.test' } },
});
const ids = { in: people.map((p) => p.id) };
await db.auditEvent.deleteMany({ where: { userId: ids } });
await db.loginSession.deleteMany({ where: { userId: ids } });
await db.membership.deleteMany({ where: { userId: ids } });
await db.user.deleteMany({ where: { id: ids } });

// Todo lo demás se reconoce porque su nombre empieza por «e2e ».
const name = { startsWith: 'e2e ' };
const sales = {
  OR: [{ customer: { name } }, { lines: { some: { item: { name } } } }],
};
await db.orderReturnLine.deleteMany({ where: { return: { order: sales } } });
await db.orderReturn.deleteMany({ where: { order: sales } });
await db.paymentRecord.deleteMany({ where: { order: sales } });
const orders = (await db.salesOrder.findMany({ where: sales, select: { id: true } })).map((o) => o.id);
const orderId = { in: orders };

const items = await db.inventoryItem.findMany({ where: { name } });
const where = { itemId: { in: items.map((i) => i.id) } };
const purchases = { OR: [{ supplier: { name } }, { lines: { some: { item: { name } } } }] };
const bought = (await db.purchase.findMany({ where: purchases, select: { id: true } })).map((p) => p.id);
await db.purchaseLine.deleteMany({ where: { purchaseId: { in: bought } } });
await db.stockMovement.deleteMany({ where: { ...where, reversesId: { not: null } } });
await db.stockMovement.deleteMany({ where });
await db.orderLine.deleteMany({ where: { orderId } });
await db.salesOrder.deleteMany({ where: { id: orderId } });
// Los pedidos de prueba no deben dejar un hueco en la numeración.
if (orders.length)
  await db.$executeRaw`UPDATE order_counters SET last_number = (
    SELECT COALESCE(MAX(number), 0) FROM sales_orders
    WHERE sales_orders.organization_id = order_counters.organization_id)`;
await db.customer.deleteMany({ where: { name } });
await db.purchase.deleteMany({ where: { id: { in: bought } } });
await db.lot.deleteMany({ where });
await db.inventoryItem.deleteMany({ where: { id: where.itemId } });

const plot = { name };
await db.expense.deleteMany({ where: { OR: [{ supplier: { name } }, { plot }, { concept: name }] } });
await db.supplier.deleteMany({ where: { name } });
await db.activity.deleteMany({ where: { plot } });
await db.task.deleteMany({ where: { plot } });
await db.planting.deleteMany({ where: { plot } });
await db.plot.deleteMany({ where: plot });
await db.crop.deleteMany({ where: { name } });
await db.campaign.deleteMany({ where: { name } });
await db.$disconnect();
