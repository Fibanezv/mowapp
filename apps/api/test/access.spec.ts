import type { INestApplication } from '@nestjs/common';
import { ROLES } from '@mowapp/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { describeApi } from '../src/app.js';
import type { PrismaService } from '../src/common/prisma.service.js';
import {
  address,
  login,
  PASSWORD,
  orderLine,
  purchaseLine,
  samples,
  start,
  tenant,
  unique,
} from './helpers.js';

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Tenant = Awaited<ReturnType<typeof tenant>>;

let app: INestApplication;
let db: PrismaService;
let mine: Tenant;
let other: Tenant;

beforeAll(async () => {
  ({ app, db } = await start());
  [mine, other] = await Promise.all([tenant(db, [...ROLES]), tenant(db)]);
});
afterAll(async () => {
  await mine.remove();
  await other.remove();
  await app.close();
});

const person = (role: string) => mine.people.find((p) => p.role === role)!;
const anonymous = () => request(app.getHttpServer());
const routes = () =>
  Object.entries(describeApi(app).paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => ({ method: method as Method, path: path.replace('/api/v1', '') })),
  );
const PUBLIC = ['get /health', 'post /auth/login'];
const NO_ID = '00000000-0000-4000-8000-000000000000';
const fill = (path: string, id = NO_ID) => path.replace(/\{\w+\}/g, id);

const archivable = (path: string, id: string, body: object) => ({
  [`patch /${path}/{id}`]: { id, body },
  [`post /${path}/{id}/archive`]: { id },
  [`post /${path}/{id}/restore`]: { id },
  [`delete /${path}/{id}`]: { id },
});

/** Se aplica sola a cada ruta nueva: si le falta una regla o un caso, falla. */
describe('todas las rutas', () => {
  it('piden sesión, salvo las públicas', async () => {
    const all = routes();
    expect(all.length).toBeGreaterThan(15);
    for (const { method, path } of all) {
      const client = anonymous();
      const res = await client[method](`/api/v1${fill(path)}`).send({});
      const open = PUBLIC.includes(`${method} ${path}`);
      expect([method, path, res.status === 401 || res.status === 403]).toEqual([method, path, !open]);
    }
  });

  it('rechazan los cambios sin el código de seguridad', async () => {
    const owner = await login(app, person('owner').email);
    const writes = routes().filter((r) => r.method !== 'get' && !PUBLIC.includes(`${r.method} ${r.path}`));
    for (const { method, path } of writes)
      for (const token of ['', 'falso', 'x'.repeat(owner.csrf.length)]) {
        const res = await owner.call(method, fill(path), token).send({});
        expect([method, path, res.status, res.body.code]).toEqual([method, path, 403, 'csrf']);
      }
  });

  it('con identificador, no llegan a los datos de otra empresa', async () => {
    const organizationId = other.id;
    const [task, farm, plot, crop, campaign] = await Promise.all([
      db.task.create({ data: { organizationId, title: 'Secreta' } }),
      db.farm.create({ data: { organizationId, name: 'Ajena' } }),
      db.plot.create({ data: { organizationId, name: 'Ajena', centroidLat: 40, centroidLon: -1 } }),
      db.crop.create({ data: { organizationId, name: 'Ajeno', varieties: [] } }),
      db.campaign.create({ data: { organizationId, name: 'Ajena' } }),
    ]);
    const planting = await db.planting.create({
      data: { organizationId, plotId: plot.id, cropId: crop.id },
    });
    const activity = await db.activity.create({
      data: { organizationId, plotId: plot.id, kind: 'labor', performedAt: new Date('2026-01-01') },
    });
    const item = await db.inventoryItem.create({ data: { organizationId, name: 'Ajeno', unit: 'kg' } });
    const lot = await db.lot.create({ data: { organizationId, itemId: item.id, code: 'AJENO' } });
    const movement = await db.stockMovement.create({
      data: {
        organizationId,
        itemId: item.id,
        kind: 'entrada',
        delta: 0,
        reason: 'Ajeno',
        performedAt: new Date('2026-01-01'),
      },
    });
    const customer = await db.customer.create({ data: { organizationId, name: 'Ajeno' } });
    const day = new Date('2026-01-01');
    const order = await db.salesOrder.create({
      data: {
        organizationId,
        customerId: customer.id,
        number: 1,
        date: day,
        totalCents: 100,
        status: 'delivered',
        lines: { create: { description: 'Ajena', quantity: 1, unitPrice: 1, totalCents: 100 } },
      },
      include: { lines: true },
    });
    const payment = await db.paymentRecord.create({
      data: { organizationId, orderId: order.id, amountCents: 0, date: day, idempotencyKey: 'ajeno' },
    });
    const giveBack = await db.orderReturn.create({
      data: { organizationId, orderId: order.id, date: day, idempotencyKey: 'ajena' },
    });
    const supplier = await db.supplier.create({ data: { organizationId, name: 'Ajeno' } });
    const purchase = await db.purchase.create({
      data: {
        organizationId,
        supplierId: supplier.id,
        date: day,
        totalCents: 100,
        idempotencyKey: 'ajena',
        requestHash: '',
        lines: { create: { description: 'Ajena', quantity: 1, unitPrice: 1, totalCents: 100 } },
      },
      include: { lines: true },
    });
    const expense = await db.expense.create({
      data: { organizationId, category: 'otros', date: day, amountCents: 100 },
    });
    const own = await db.plot.create({ data: { organizationId: mine.id, name: 'Propia' } });
    const ownCrop = await db.crop.create({
      data: { organizationId: mine.id, name: 'Propio', varieties: [] },
    });
    const bodies = samples(own.id, ownCrop.id);
    const foreign = await login(app, other.people[0]!.email);
    const device = (await foreign.call('get', '/profile/sessions')).body[0].id as string;
    const member = other.people[0]!.memberId;
    const cases: Record<string, { id: string; body?: object }> = {
      'patch /tasks/{id}': { id: task.id, body: { status: 'done' } },
      'put /tasks/{id}': { id: task.id, body: bodies.task },
      'patch /tasks/{id}/date': { id: task.id, body: { dueAt: '2026-01-01' } },
      'delete /tasks/{id}': { id: task.id },
      'get /activities/{id}': { id: activity.id },
      'put /activities/{id}': { id: activity.id, body: bodies.activity },
      'delete /activities/{id}': { id: activity.id },
      'patch /plantings/{id}': { id: planting.id, body: bodies.planting },
      'delete /plantings/{id}': { id: planting.id },
      'patch /campaigns/{id}': { id: campaign.id, body: { name: 'Mía', startDate: '', endDate: '' } },
      'post /campaigns/{id}/close': { id: campaign.id },
      'post /campaigns/{id}/reopen': { id: campaign.id },
      'delete /campaigns/{id}': { id: campaign.id },
      ...archivable('farms', farm.id, bodies.farm),
      ...archivable('plots', plot.id, bodies.plot),
      ...archivable('crops', crop.id, bodies.crop),
      ...archivable('items', item.id, bodies.item),
      'get /items/{id}': { id: item.id },
      'get /lots/{id}': { id: lot.id },
      'patch /lots/{id}': { id: lot.id, body: { code: 'MÍO', expiresAt: '', notes: '' } },
      'post /movements/{id}/reverse': { id: movement.id },
      ...archivable('customers', customer.id, bodies.customer),
      'get /customers/{id}': { id: customer.id },
      'get /orders/{id}': { id: order.id },
      'put /orders/{id}': { id: order.id, body: { ...bodies.order, customerId: customer.id, key: NO_ID } },
      'patch /orders/{id}': { id: order.id, body: { dueAt: '', notes: 'Mío' } },
      'delete /orders/{id}': { id: order.id },
      'post /orders/{id}/confirm': { id: order.id },
      'post /orders/{id}/deliver': { id: order.id, body: { date: '2026-01-01' } },
      'post /orders/{id}/undo-delivery': { id: order.id },
      'post /orders/{id}/cancel': { id: order.id },
      'post /orders/{id}/payments': { id: order.id, body: { ...bodies.payment, key: NO_ID } },
      'post /orders/{id}/returns': {
        id: order.id,
        body: {
          key: NO_ID,
          date: '2026-01-02',
          reason: '',
          lines: [{ lineId: order.lines[0]!.id, quantity: '1' }],
        },
      },
      'post /payments/{id}/cancel': { id: payment.id },
      'post /returns/{id}/cancel': { id: giveBack.id },
      ...archivable('suppliers', supplier.id, bodies.supplier),
      'get /suppliers/{id}': { id: supplier.id },
      'get /purchases/{id}': { id: purchase.id },
      'put /purchases/{id}': {
        id: purchase.id,
        body: { ...bodies.purchase, supplierId: supplier.id, key: NO_ID },
      },
      'patch /purchases/{id}': {
        id: purchase.id,
        body: { supplierId: supplier.id, date: '2026-01-01', reference: '', notes: 'Mía', lines: [] },
      },
      'delete /purchases/{id}': { id: purchase.id },
      'post /purchases/{id}/receive': {
        id: purchase.id,
        body: { date: '2026-01-01', lines: [{ lineId: purchase.lines[0]!.id, lotCode: '', expiresAt: '' }] },
      },
      'post /purchases/{id}/undo-receipt': { id: purchase.id },
      'put /expenses/{id}': { id: expense.id, body: bodies.expense },
      'delete /expenses/{id}': { id: expense.id },
      'get /weather/{id}': { id: plot.id },
      'delete /profile/sessions/{id}': { id: device },
      'patch /team/{id}': { id: member, body: { role: 'viewer' } },
      'post /team/{id}/deactivate': { id: member },
      'post /team/{id}/reactivate': { id: member },
      'post /team/{id}/reset-password': { id: member },
    };
    const owner = await login(app, person('owner').email);
    for (const { method, path } of routes().filter((r) => r.path.includes('{'))) {
      const name = `${method} ${path.replace(/\{\w+\}/, '{id}')}`;
      expect(Object.keys(cases)).toContain(name);
      const { id, body } = cases[name]!;
      const res = await owner.call(method, fill(path, id)).send(body);
      expect([name, res.status]).toEqual([name, 404]);
    }
    expect((await db.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe('pending');
    await foreign.call('get', '/auth/session').expect(200);

    // Tampoco se pueden enlazar desde un formulario propio.
    const ownCustomer = await db.customer.create({ data: { organizationId: mine.id, name: 'Propio' } });
    const ownItem = await db.inventoryItem.create({
      data: { organizationId: mine.id, name: 'Propio', unit: 'kg', trackLots: true },
    });
    const sale = { ...bodies.order, key: NO_ID, customerId: ownCustomer.id };
    const ownSupplier = await db.supplier.create({ data: { organizationId: mine.id, name: 'Propio' } });
    const buy = { ...bodies.purchase, key: NO_ID, supplierId: ownSupplier.id };
    const links: [string, object, string][] = [
      ['/orders', { ...sale, customerId: customer.id }, 'customerId'],
      ['/orders', { ...sale, lines: [orderLine({ itemId: item.id })] }, 'lines.0.itemId'],
      ['/orders', { ...sale, lines: [orderLine({ itemId: ownItem.id, lotId: lot.id })] }, 'lines.0.lotId'],
      ['/purchases', { ...buy, supplierId: supplier.id }, 'supplierId'],
      ['/purchases', { ...buy, lines: [purchaseLine({ itemId: item.id })] }, 'lines.0.itemId'],
      ['/expenses', { ...bodies.expense, supplierId: supplier.id }, 'supplierId'],
      ['/expenses', { ...bodies.expense, plotId: plot.id }, 'plotId'],
      ['/expenses', { ...bodies.expense, plotId: own.id, plantingId: planting.id }, 'plantingId'],
      ['/plots', { ...bodies.plot, farmId: farm.id }, 'farmId'],
      ['/plantings', { ...bodies.planting, plotId: plot.id }, 'plotId'],
      ['/plantings', { ...bodies.planting, cropId: crop.id }, 'cropId'],
      ['/plantings', { ...bodies.planting, campaignId: campaign.id }, 'campaignId'],
      ['/tasks', { ...bodies.task, plotId: plot.id }, 'plotId'],
      ['/tasks', { ...bodies.task, assigneeId: other.people[0]!.userId }, 'assigneeId'],
      ['/activities', { ...bodies.activity, plotId: plot.id }, 'plotId'],
      ['/activities', { ...bodies.activity, plantingId: planting.id }, 'plantingId'],
      ['/items', { ...bodies.item, cropId: crop.id }, 'cropId'],
      ['/movements', { ...bodies.movement, itemId: item.id }, 'itemId'],
      [
        '/activities',
        { ...bodies.activity, inputs: [{ itemId: item.id, lotId: '', quantity: '1' }] },
        'inputs.0.itemId',
      ],
    ];
    for (const [path, body, field] of links) {
      const res = await owner.call('post', path).send(body);
      expect([path, res.status, Object.keys(res.body.fields ?? {})]).toEqual([path, 422, [field]]);
    }
    await owner
      .call('post', '/activities')
      .send({ ...bodies.activity, taskId: task.id })
      .expect(404);
  });
});

describe('sesión', () => {
  const attempt = (email: string, password: string, from = address()) =>
    anonymous().post('/api/v1/auth/login').set('X-Forwarded-For', from).send({ email, password });

  it('guarda solo la huella y protege la cookie', async () => {
    const res = await attempt(person('owner').email.toUpperCase(), PASSWORD).expect(200);
    const cookie = res.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const token = /mowapp_session=([^;]+)/.exec(cookie)![1]!;
    expect(await db.loginSession.count({ where: { tokenHash: token } })).toBe(0);
    expect(JSON.stringify(res.body)).not.toContain('argon2');
  });

  it('responde igual si falla el correo o la contraseña', async () => {
    const [a, b] = await Promise.all([
      attempt(person('owner').email, 'otra').expect(401),
      attempt(`nadie-${unique()}@ejemplo.test`, 'otra').expect(401),
    ]);
    expect(a.body).toEqual(b.body);
  });

  it('acepta contraseñas creadas por el piloto', async () => {
    const { userId, email } = person('viewer');
    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: userId } });
    const pilot =
      '$argon2id$v=19$m=65536,t=3,p=4$WyQe65qVybHKk74XpaIeNQ$E6Cjw1Rc6FA6LBUaHTV0+PqVeKQQ7/J9I9WUoP1SH9M';
    await db.user.update({ where: { id: userId }, data: { passwordHash: pilot } });
    await attempt(email, 'prueba-de-compatibilidad').expect(200);
    await db.user.update({ where: { id: userId }, data: { passwordHash } });
  });

  it('bloquea tras cinco fallos, también si llegan a la vez', async () => {
    const team = await tenant(db);
    const { email } = team.people[0]!;
    const all = await Promise.all(Array.from({ length: 12 }, () => attempt(email, 'mala')));
    expect(all.filter((r) => r.status === 401)).toHaveLength(5);
    expect(all.filter((r) => r.status === 429)).toHaveLength(7);
    await attempt(email, PASSWORD).expect(429);
    await team.remove();
  });

  it('varias personas pueden entrar a la vez', async () => {
    const all = [...mine.people, ...mine.people, ...mine.people].map((p) => attempt(p.email, PASSWORD));
    expect((await Promise.all(all)).map((r) => r.status)).toEqual(all.map(() => 200));
  });

  it('caduca y se cierra', async () => {
    const a = await login(app, person('sales').email);
    await a.call('post', '/auth/logout').expect(204);
    await a.call('get', '/auth/session').expect(401);
    const b = await login(app, person('sales').email);
    await db.loginSession.updateMany({
      where: { userId: person('sales').userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await b.call('get', '/auth/session').expect(401);
  });

  it('cambiar la contraseña cierra los demás dispositivos', async () => {
    const team = await tenant(db);
    const { email } = team.people[0]!;
    const [here, there] = [await login(app, email), await login(app, email)];
    const wrong = await here
      .call('post', '/auth/password')
      .send({ current: 'mala', next: 'una nueva bien larga' });
    expect(wrong.status).toBe(422);
    expect(Object.keys(wrong.body.fields)).toEqual(['current']);
    const next = 'una nueva bien larga';
    const res = await here.call('post', '/auth/password').send({ current: PASSWORD, next }).expect(200);
    await there.call('get', '/auth/session').expect(401);
    await here.call('get', '/auth/session').expect(401);
    const cookie = res.headers['set-cookie']![0]!.split(';')[0]!;
    await anonymous().get('/api/v1/auth/session').set('Cookie', cookie).expect(200);
    await attempt(email, PASSWORD).expect(401);
    await team.remove();
  });
});

describe('permisos por rol', () => {
  it('solo quien puede ve ventas, completa tareas y gestiona la empresa', async () => {
    const task = await db.task.create({ data: { organizationId: mine.id, title: 'Podar' } });
    const expected = {
      owner: { sales: true, task: 200, org: 200, team: 200 },
      manager: { sales: true, task: 200, org: 403, team: 403 },
      worker: { sales: false, task: 200, org: 403, team: 403 },
      sales: { sales: true, task: 403, org: 403, team: 403 },
      viewer: { sales: false, task: 403, org: 403, team: 403 },
    };
    const org = { name: 'Prueba', taxId: '', address: '', phone: '', areaUnit: 'm2' };
    for (const role of ROLES) {
      const who = await login(app, person(role).email);
      const board = await who.call('get', '/figures?from=2026-01-01&to=2026-12-31').expect(200);
      const got = {
        sales: board.body.sales !== null && board.body.owed !== null,
        task: (await who.call('patch', `/tasks/${task.id}`).send({ status: 'done' })).status,
        org: (await who.call('patch', '/organization').send(org)).status,
        team: (await who.call('get', '/team')).status,
      };
      expect([role, got]).toEqual([role, expected[role]]);
    }
    expect(await db.auditEvent.count({ where: { resourceId: task.id, action: 'task.status' } })).toBe(3);
  });
});

describe('equipo', () => {
  it('da de alta, obliga a cambiar la contraseña y corta el acceso al dar de baja', async () => {
    const team = await tenant(db);
    const owner = await login(app, team.people[0]!.email);
    const email = `t-${unique()}@ejemplo.test`;
    const created = await owner
      .call('post', '/team')
      .send({ name: 'Nueva', email, role: 'worker' })
      .expect(201);
    const { member, temporaryPassword } = created.body;
    const again = await owner
      .call('post', '/team')
      .send({ name: 'Nueva', email, role: 'worker' })
      .expect(409);
    expect(again.body.fields.email).toBeTruthy();

    const fresh = await login(app, email, temporaryPassword);
    expect(fresh.body.mustChangePassword).toBe(true);
    expect((await fresh.call('get', '/dashboard').expect(403)).body.code).toBe('cambio_pendiente');
    const next = 'una contraseña mía';
    await fresh.call('post', '/auth/password').send({ current: temporaryPassword, next }).expect(200);

    const active = await login(app, email, next);
    await active.call('get', '/dashboard').expect(200);
    await owner.call('patch', `/team/${member.id}`).send({ role: 'manager' }).expect(200);
    expect((await active.call('get', '/auth/session')).body.role).toBe('manager');
    await owner.call('post', `/team/${member.id}/deactivate`).expect(200);
    await active.call('get', '/dashboard').expect(401);
    await owner.call('post', `/team/${member.id}/reactivate`).expect(200);
    await login(app, email, next);

    const reset = await owner.call('post', `/team/${member.id}/reset-password`).expect(200);
    await login(app, email, reset.body.temporaryPassword);
    await team.remove();
  });

  it('siempre queda un propietario, aunque dos se den de baja a la vez', async () => {
    for (let i = 0; i < 4; i++) {
      const team = await tenant(db, ['owner', 'owner']);
      const [a, b] = team.people as [Tenant['people'][0], Tenant['people'][0]];
      const [sa, sb] = [await login(app, a.email), await login(app, b.email)];
      await sa.call('post', `/team/${a.memberId}/deactivate`).expect(409);
      await Promise.all([
        sa.call('post', `/team/${b.memberId}/deactivate`),
        sb.call('patch', `/team/${a.memberId}`).send({ role: 'viewer' }),
      ]);
      const owners = await db.membership.count({
        where: { organizationId: team.id, role: 'owner', active: true },
      });
      expect(owners).toBe(1);
      await team.remove();
    }
  });
});

describe('perfil', () => {
  it('pide la contraseña para cambiar el correo', async () => {
    const team = await tenant(db, ['worker']);
    const me = await login(app, team.people[0]!.email);
    await me
      .call('patch', '/profile')
      .send({ name: 'Otro nombre', email: team.people[0]!.email })
      .expect(200);
    const email = `t-${unique()}@ejemplo.test`;
    await me.call('patch', '/profile').send({ name: 'Otro nombre', email }).expect(422);
    await me.call('patch', '/profile').send({ name: 'Otro nombre', email, password: PASSWORD }).expect(200);
    await login(app, email);
    expect((await me.call('get', '/profile/sessions')).body).toHaveLength(2);
    await me.call('delete', '/profile/sessions').expect(204);
    expect((await me.call('get', '/profile/sessions')).body).toHaveLength(1);
    await team.remove();
  });
});
