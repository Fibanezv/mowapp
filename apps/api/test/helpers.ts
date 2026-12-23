import type { INestApplication } from '@nestjs/common';
import type { Role } from '@mowapp/shared';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/common/passwords.js';
import { PrismaService } from '../src/common/prisma.service.js';

export const PASSWORD = 'contraseña de prueba';
const passwordHash = hashPassword(PASSWORD);
let count = 0;
export const unique = () => `${process.pid}-${Date.now()}-${++count}`;
/** Una dirección distinta en cada llamada, para no compartir el límite de intentos. */
export const address = () => `10.${++count % 250}.${Math.floor(Math.random() * 250)}.${process.pid % 250}`;

export async function start() {
  const app = await createApp();
  await app.init();
  return { app, db: app.get(PrismaService) };
}

export async function login(app: INestApplication, email: string, password = PASSWORD) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', address())
    .send({ email, password })
    .expect(200);
  const cookie = res.headers['set-cookie']![0]!.split(';')[0]!;
  const csrf = res.body.csrfToken as string;
  const call = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, token = csrf) =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set('Cookie', cookie).set('X-CSRF-Token', token);
  return { call, cookie, csrf, body: res.body };
}

/** Empresa con una persona por rol, separada de los datos de ejemplo. */
export async function tenant(db: PrismaService, roles: Role[] = ['owner']) {
  const org = await db.organization.create({ data: { name: `Prueba ${unique()}` } });
  const people = await Promise.all(
    roles.map(async (role) => {
      const user = await db.user.create({
        data: {
          name: `Prueba ${role}`,
          email: `t-${unique()}@ejemplo.test`,
          passwordHash: await passwordHash,
        },
      });
      const member = await db.membership.create({ data: { role, userId: user.id, organizationId: org.id } });
      return { role, email: user.email, userId: user.id, memberId: member.id };
    }),
  );
  const remove = async () => {
    const where = { organizationId: org.id };
    const users = (await db.membership.findMany({ where })).map((m) => m.userId);
    await db.auditEvent.deleteMany({ where });
    await db.loginSession.deleteMany({ where });
    await db.orderReturnLine.deleteMany({ where: { return: where } });
    await db.orderReturn.deleteMany({ where });
    await db.stockMovement.deleteMany({ where: { ...where, reversesId: { not: null } } });
    await db.stockMovement.deleteMany({ where });
    await db.paymentRecord.deleteMany({ where });
    await db.orderLine.deleteMany({ where: { order: where } });
    await db.salesOrder.deleteMany({ where });
    await db.orderCounter.deleteMany({ where });
    await db.customer.deleteMany({ where });
    await db.lot.deleteMany({ where });
    await db.inventoryItem.deleteMany({ where });
    await db.activity.deleteMany({ where });
    await db.task.deleteMany({ where });
    await db.planting.deleteMany({ where });
    await db.campaign.deleteMany({ where });
    await db.crop.deleteMany({ where });
    await db.plot.deleteMany({ where });
    await db.farm.deleteMany({ where });
    await db.membership.deleteMany({ where });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.organization.delete({ where: { id: org.id } });
  };
  return { id: org.id, people, remove };
}

/** Un formulario válido de cada tipo. */
export const samples = (plotId: string, cropId: string) => ({
  farm: { name: 'Finca', location: '', notes: '' },
  plot: {
    name: 'Parcela',
    farmId: '',
    location: '',
    declaredAreaHa: '',
    irrigation: '',
    soil: '',
    reference: '',
    notes: '',
    ring: [] as [number, number][],
  },
  crop: { name: 'Cultivo', permanent: false, varieties: [] as string[] },
  planting: {
    plotId,
    cropId,
    variety: '',
    campaignId: '',
    status: 'active',
    plantedAt: '2026-01-10',
    finishedAt: '',
    plantCount: '',
    spacing: '',
    notes: '',
  },
  task: {
    title: 'Podar',
    plotId,
    assigneeId: '',
    dueAt: '2026-01-31',
    priority: 'normal',
    kind: '',
    repeat: '',
    notes: '',
  },
  activity: {
    kind: 'labor',
    plotId,
    plantingId: '',
    date: '2026-01-12',
    hours: '1,5',
    people: '',
    cubicMeters: '',
    quantity: '',
    unit: '',
    quality: '',
    destination: '',
    notes: 'Poda',
    inputs: [] as { itemId: string; lotId: string; quantity: string }[],
  },
  item: {
    name: 'Artículo',
    category: 'insumo',
    unit: 'kg',
    min: '',
    unitCost: '',
    cropId: '',
    trackLots: false,
    notes: '',
  },
  movement: {
    itemId: '',
    kind: 'entrada',
    quantity: '10',
    date: '2026-01-12',
    reason: '',
    lotId: '',
    lotCode: '',
    expiresAt: '',
  },
  customer: {
    name: 'Cliente',
    taxId: '',
    email: '',
    phone: '',
    address: '',
    deliveryAddress: '',
    notes: '',
  },
  /** Con una línea suelta. La clave tiene que ser distinta en cada pedido. */
  order: {
    customerId: '',
    date: '2026-01-12',
    dueAt: '',
    notes: '',
    lines: [orderLine({ description: 'Reparto' })],
    confirm: false,
  },
  payment: { amount: '1', method: 'efectivo', date: '2026-01-13', notes: '', refund: false },
});

export const orderLine = (more: object = {}) => ({
  itemId: '',
  lotId: '',
  description: '',
  quantity: '1',
  unitPrice: '1',
  ...more,
});
