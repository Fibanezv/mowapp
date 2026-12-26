import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  type ActivityView,
  type CostSummary,
  type Figures,
  type ExpenseView,
  type ItemView,
  type MovementView,
  type Page,
  type PurchaseDetail,
  type PurchaseView,
  ROLES,
  type SupplierFigures,
  type SupplierView,
} from '@mowapp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, purchaseLine, samples, start, tenant, unique } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let org: Awaited<ReturnType<typeof tenant>>;
const as = {} as Record<(typeof ROLES)[number], Awaited<ReturnType<typeof login>>['call']>;
let forms: ReturnType<typeof samples>;
let supplierId: string;

beforeAll(async () => {
  ({ app, db } = await start());
  org = await tenant(db, [...ROLES]);
  for (const p of org.people) as[p.role] = (await login(app, p.email)).call;
  forms = samples('', '');
  const plotId = await create('plots', { ...forms.plot, name: 'Base' });
  const cropId = await create('crops', { ...forms.crop, name: 'Base' });
  forms = samples(plotId, cropId);
  supplierId = await newSupplier();
});
afterAll(async () => {
  await org.remove();
  await app.close();
});

const create = async (path: string, body: object): Promise<string> =>
  (await as.manager('post', `/${path}`).send(body).expect(201)).body.id;
const newSupplier = () => create('suppliers', { ...forms.supplier, name: `Proveedor ${unique()}` });
const newItem = (more: object = {}) =>
  create('items', { ...forms.item, name: `Artículo ${unique()}`, ...more });
const newPlot = () => create('plots', { ...forms.plot, name: `Parcela ${unique()}`, declaredAreaHa: '2' });
const read = async (id: string) => (await as.manager('get', `/items/${id}`).expect(200)).body as ItemView;
/** Existencias y coste medio. */
const state = async (id: string) => {
  const { quantity, unitCost } = await read(id);
  return [quantity, unitCost];
};
const moveIt = async (itemId: string, kind: string, quantity: string, more: object = {}) =>
  (
    await as
      .manager('post', '/movements')
      .send({ ...forms.movement, itemId, kind, quantity, reason: 'Prueba', ...more })
      .expect(201)
  ).body as MovementView;
const form = (lines: object[], more: object = {}) => ({
  ...forms.purchase,
  key: randomUUID(),
  supplierId,
  lines,
  ...more,
});
const line = (itemId: string, quantity: string, unitPrice: string, more: object = {}) =>
  purchaseLine({ itemId, quantity, unitPrice, ...more });
const send = (body: object) => as.manager('post', '/purchases').send(body);
const buy = async (lines: object[], more: object = {}) =>
  (await send(form(lines, { receive: true, ...more })).expect(201)).body as PurchaseDetail;
const act = (id: string, what: string, body: object = {}) =>
  as.manager('post', `/purchases/${id}/${what}`).send(body);
const fix = (p: PurchaseDetail, prices: string[]) =>
  as.manager('patch', `/purchases/${p.id}`).send({
    supplierId: p.supplierId,
    date: p.date,
    reference: '',
    notes: '',
    lines: p.lines.map((l, i) => ({ lineId: l.id, unitPrice: prices[i] })),
  });
const work = async (more: object, role: 'manager' | 'worker' = 'manager') =>
  (
    await as[role]('post', '/activities')
      .send({ ...forms.activity, ...more })
      .expect(201)
  ).body as ActivityView;
const costs = async (query = '') =>
  (await as.manager('get', `/costs${query}`).expect(200)).body as CostSummary;
const setHour = (hourCost: string) =>
  as
    .owner('patch', '/organization')
    .send({ name: 'Prueba', taxId: '', address: '', phone: '', areaUnit: 'ha', hourCost })
    .expect(200);

describe('permisos', () => {
  it('solo propietario y gestión ven compras, gastos y costes', async () => {
    const itemId = await newItem();
    const { id } = await buy([line(itemId, '10', '2')]);
    const done = await work({ hours: '1', hourCost: '10', inputs: [{ itemId, lotId: '', quantity: '1' }] });
    for (const role of ROLES) {
      const allowed = role === 'owner' || role === 'manager';
      const paths = ['/suppliers', '/purchases', `/purchases/${id}`, '/expenses', '/costs'];
      const statuses = await Promise.all(paths.map(async (path) => (await as[role]('get', path)).status));
      expect([role, statuses]).toEqual([role, paths.map(() => (allowed ? 200 : 403))]);
      const list = (await as[role]('get', '/activities?pageSize=100')).body as Page<ActivityView>;
      const cost = list.items.find((a) => a.id === done.id)!.cost;
      expect([role, cost]).toEqual([
        role,
        allowed ? { hourCost: 10, labourCents: 1000, inputsCents: 200 } : null,
      ]);
      const moves = (await as[role]('get', `/movements?itemId=${itemId}`)).body as Page<MovementView>;
      const entry = moves.items.find((m) => m.kind === 'entrada')!;
      expect([entry.purchaseId, entry.unitCost, entry.supplier !== null]).toEqual(
        allowed ? [id, 2, true] : [null, null, false],
      );
      expect(JSON.stringify(moves)).toMatch(allowed ? /Proveedor/ : /^((?!Proveedor).)*$/);
    }
  });
});

describe('proveedores', () => {
  it('se corrigen, se archivan y solo se borran sin compras ni gastos', async () => {
    const id = await newSupplier();
    const get = async () => (await as.manager('get', `/suppliers/${id}`).expect(200)).body as SupplierView;
    const changed = { ...forms.supplier, name: 'Otro', email: 'A@Ejemplo.test' };
    await as.manager('patch', `/suppliers/${id}`).send(changed).expect(200);
    expect(await get()).toMatchObject({ name: 'Otro', email: 'a@ejemplo.test', purchases: 0 });
    const expense = await create('expenses', { ...forms.expense, supplierId: id });
    await as.manager('delete', `/suppliers/${id}`).expect(409);
    await buy([purchaseLine({ description: 'Portes', unitPrice: '3' })], { supplierId: id });
    expect(await get()).toMatchObject({ purchases: 1, expenses: 1, boughtCents: 300, spentCents: 1000 });
    await as.manager('post', `/suppliers/${id}/archive`).expect(200);
    const res = await send(form([purchaseLine({ description: 'Portes' })], { supplierId: id })).expect(422);
    expect(res.body.fields.supplierId).toBeTruthy();
    await as.manager('post', `/suppliers/${id}/restore`).expect(200);
    await as.manager('delete', `/expenses/${expense}`).expect(204);
    await as.manager('delete', `/suppliers/${id}`).expect(409);
    await as.manager('delete', `/suppliers/${await newSupplier()}`).expect(204);
  });
});

describe('compras', () => {
  it('pendiente no toca el almacén; se cambia, se recibe con su lote y se deshace', async () => {
    const [plain, lots] = [await newItem(), await newItem({ trackLots: true })];
    const body = form([
      line(plain, '10', '1,5'),
      line(lots, '4', '2,25'),
      purchaseLine({ description: 'Portes' }),
    ]);
    const { id, totalCents, status } = (await send(body).expect(201)).body as PurchaseDetail;
    expect([totalCents, status]).toEqual([2500, 'pending']);
    expect(await state(plain)).toEqual([0, null]);
    await as
      .manager('put', `/purchases/${id}`)
      .send({ ...body, reference: 'ALB-1' })
      .expect(200);
    const row = (await as.manager('get', `/purchases/${id}`)).body as PurchaseDetail;
    const receipt = (lotCode: string) => ({
      date: '2026-01-13',
      lines: row.lines.map((l) => ({
        lineId: l.id,
        lotCode: l.trackLots ? lotCode : '',
        expiresAt: l.trackLots ? '2027-01-01' : '',
      })),
    });
    const refused = await act(id, 'receive', receipt('')).expect(422);
    expect(Object.keys(refused.body.fields)).toEqual(['lines.1.lotCode']);
    expect(await state(plain)).toEqual([0, null]);
    const got = (await act(id, 'receive', receipt('L-1')).expect(200)).body as PurchaseDetail;
    expect([got.status, got.receivedAt, got.reference]).toEqual(['received', '2026-01-13', 'ALB-1']);
    expect(got.lines[1]!.lotId).toBeTruthy();
    expect(await state(plain)).toEqual([10, 1.5]);
    expect((await read(lots)).lots[0]).toMatchObject({ code: 'L-1', quantity: 4, expiresAt: '2027-01-01' });
    // Recibida no se recibe otra vez, ni se borra, ni cambia de cantidades.
    await act(id, 'receive', receipt('L-1')).expect(409);
    await as.manager('put', `/purchases/${id}`).send(body).expect(409);
    await as.manager('delete', `/purchases/${id}`).expect(409);
    // Tampoco se anula su entrada por separado.
    const moves = (await as.manager('get', `/movements?itemId=${plain}`)).body as Page<MovementView>;
    expect(moves.items[0]!.reversible).toBe(false);
    await as.manager('post', `/movements/${moves.items[0]!.id}/reverse`).expect(409);
    await act(id, 'undo-receipt').expect(200);
    await act(id, 'undo-receipt').expect(409);
    expect((await state(plain))[0]).toBe(0);
    await as.manager('delete', `/purchases/${id}`).expect(204);
    expect((await as.manager('get', `/movements?itemId=${plain}`)).body.total).toBe(2);
  });

  it('no se deshace si parte ya se ha gastado', async () => {
    const itemId = await newItem();
    const { id } = await buy([line(itemId, '10', '1')]);
    await moveIt(itemId, 'salida', '3');
    expect((await act(id, 'undo-receipt').expect(409)).body.message).toContain('solo quedan 7 kg');
    expect(await state(itemId)).toEqual([7, 1]);
  });

  it('reintentar no la repite, aunque lleguen a la vez', async () => {
    const itemId = await newItem();
    const body = form([line(itemId, '10', '1')], { receive: true });
    const all = await Promise.all(Array.from({ length: 5 }, () => send(body)));
    expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(all.map((r) => r.body.id)).size).toBe(1);
    expect((await state(itemId))[0]).toBe(10);
    expect((await send({ ...body, notes: 'Otra' }).expect(409)).body.code).toBe('clave_repetida');
  });

  it('recibirla o deshacerla varias veces a la vez solo cuenta una', async () => {
    const itemId = await newItem();
    const { id } = (await send(form([line(itemId, '10', '1')])).expect(201)).body;
    const body = { date: '2026-01-13', lines: [] };
    const got = await Promise.all(Array.from({ length: 5 }, () => act(id, 'receive', body)));
    expect(got.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect((await state(itemId))[0]).toBe(10);
    const undone = await Promise.all(Array.from({ length: 5 }, () => act(id, 'undo-receipt')));
    expect(undone.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect((await state(itemId))[0]).toBe(0);
  });

  it('se filtran por estado, proveedor, fechas y texto', async () => {
    const own = await newSupplier();
    const make = (more: object) =>
      send(form([purchaseLine({ description: 'Mallas' })], { supplierId: own, ...more })).expect(201);
    await make({ date: '2026-01-05', reference: 'F-77' });
    await make({ date: '2026-02-05', receive: true });
    const find = async (query: string) =>
      (
        (await as.manager('get', `/purchases?supplierId=${own}${query}`).expect(200))
          .body as Page<PurchaseView>
      ).total;
    expect(await find('')).toBe(2);
    expect(await find('&status=pending')).toBe(1);
    expect(await find('&from=2026-02-01')).toBe(1);
    expect(await find('&q=F-77')).toBe(1);
    expect(await find('&q=mallas')).toBe(2);
  });
});

describe('coste medio', () => {
  it('se recalcula con cada entrada y lo gastado conserva el suyo', async () => {
    const itemId = await newItem();
    await buy([line(itemId, '100', '1')]);
    const before = await moveIt(itemId, 'salida', '20');
    expect(before.unitCost).toBe(1);
    await buy([line(itemId, '80', '2')]);
    expect(await state(itemId)).toEqual([160, 1.5]);
    const after = await moveIt(itemId, 'salida', '60');
    expect(after.unitCost).toBe(1.5);
    expect(await state(itemId)).toEqual([100, 1.5]);
    // Anular devuelve cada cosa a su precio: 100 a 1,5 más 20 a 1.
    await as.manager('post', `/movements/${before.id}/reverse`).expect(200);
    expect(await state(itemId)).toEqual([120, 1.4167]);
    await as.manager('post', `/movements/${after.id}/reverse`).expect(200);
    expect(await state(itemId)).toEqual([180, 1.4444]);
  });

  it('lo gastado y lo que queda suman lo pagado', async () => {
    const itemId = await newItem();
    let paid = 0;
    for (const [quantity, price] of [
      ['7', '1,3333'],
      ['13', '0,9171'],
      ['11', '2,0049'],
    ] as const) {
      paid += (await buy([line(itemId, quantity, price)])).totalCents;
      await moveIt(itemId, 'salida', '3,7');
    }
    const item = await db.inventoryItem.findUniqueOrThrow({
      where: { id: itemId },
      include: { movements: true },
    });
    const spent = item.movements
      .filter((m) => m.delta.lessThan(0))
      .reduce((sum, m) => sum - m.delta.toNumber() * m.unitCost!.toNumber(), 0);
    const left = item.quantity.toNumber() * item.unitCost!.toNumber();
    expect(Math.abs(spent + left - paid / 100)).toBeLessThan(0.02);
  });

  it('deshacer una recepción devuelve el coste de antes', async () => {
    const itemId = await newItem();
    await buy([line(itemId, '100', '1')]);
    const { id } = await buy([line(itemId, '100', '2')]);
    expect(await state(itemId)).toEqual([200, 1.5]);
    await act(id, 'undo-receipt').expect(200);
    expect(await state(itemId)).toEqual([100, 1]);
  });

  it('nunca queda negativo aunque se deshaga una compra cara ya gastada en parte', async () => {
    const itemId = await newItem();
    await buy([line(itemId, '100', '0,1')]);
    const { id } = await buy([line(itemId, '100', '10')]);
    await moveIt(itemId, 'salida', '90');
    await act(id, 'undo-receipt').expect(200);
    const [quantity, unitCost] = await state(itemId);
    expect(quantity).toBe(10);
    expect(unitCost).toBeGreaterThanOrEqual(0);
  });

  it('corregir el precio de una compra recibida cambia lo que queda', async () => {
    const itemId = await newItem();
    const bought = await buy([line(itemId, '100', '1'), purchaseLine({ description: 'Portes' })]);
    const spent = await moveIt(itemId, 'salida', '50');
    const fixed = (await fix(bought, ['1,2', '5']).expect(200)).body as PurchaseDetail;
    expect(fixed.totalCents).toBe(12_500);
    expect(await state(itemId)).toEqual([50, 1.2]);
    const moves = (await as.manager('get', `/movements?itemId=${itemId}`)).body as Page<MovementView>;
    expect(moves.items.find((m) => m.id === spent.id)!.unitCost).toBe(1);
    expect(moves.items.find((m) => m.kind === 'entrada')!.unitCost).toBe(1.2);
  });

  it('lo que se movió sin precio toma el primero que se conoce', async () => {
    const itemId = await newItem();
    await moveIt(itemId, 'entrada', '10');
    const spent = await moveIt(itemId, 'salida', '4');
    expect([spent.unitCost, (await read(itemId)).unitCost]).toEqual([null, null]);
    await buy([line(itemId, '6', '3')]);
    expect(await state(itemId)).toEqual([12, 3]);
    const { unitCost } = await db.stockMovement.findUniqueOrThrow({ where: { id: spent.id } });
    expect(unitCost!.toNumber()).toBe(3);
  });

  it('una entrada a mano admite precio y la ficha lo corrige sin perder decimales', async () => {
    const name = `Artículo ${unique()}`;
    const itemId = await create('items', { ...forms.item, name });
    await moveIt(itemId, 'entrada', '3', { unitCost: '1' });
    await moveIt(itemId, 'entrada', '3', { unitCost: '2' });
    await moveIt(itemId, 'entrada', '1', { unitCost: '1' });
    const exact = async () => (await db.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).unitCost!;
    expect((await exact()).toString()).toBe('1.42857143');
    const save = (unitCost: number | string) =>
      as
        .manager('patch', `/items/${itemId}`)
        .send({ ...forms.item, name, unitCost })
        .expect(200);
    await save(1.4286);
    expect((await exact()).toString()).toBe('1.42857143');
    await save('1,8');
    expect(await state(itemId)).toEqual([7, 1.8]);
  });

  it('compras y salidas a la vez no pierden ninguna', async () => {
    const itemId = await newItem();
    await buy([line(itemId, '100', '2')]);
    await Promise.all([
      ...Array.from({ length: 6 }, () => buy([line(itemId, '10', '2')])),
      ...Array.from({ length: 6 }, () => moveIt(itemId, 'salida', '5')),
    ]);
    expect(await state(itemId)).toEqual([130, 2]);
  });
});

describe('gastos', () => {
  it('se crean, se filtran, se corrigen y se borran', async () => {
    const plotId = await newPlot();
    const body = { ...forms.expense, concept: 'Vendimiadora', plotId, amount: '120,50' };
    const row = (await as.manager('post', '/expenses').send(body).expect(201)).body as ExpenseView;
    expect(row).toMatchObject({ amountCents: 12_050, plotId, locked: false });
    const find = async (query: string) =>
      (await as.manager('get', `/expenses?${query}`)).body.total as number;
    expect(await find(`plotId=${plotId}&q=vendimia&category=servicios`)).toBe(1);
    expect(await find(`plotId=${plotId}&category=agua`)).toBe(0);
    expect(await find('plotId=none&q=vendimiadora')).toBe(0);
    await as.manager('delete', `/plots/${plotId}`).expect(409);
    const put = (more: object) => as.manager('put', `/expenses/${row.id}`).send({ ...body, ...more });
    expect((await put({ amount: '80', plotId: '' }).expect(200)).body).toMatchObject({
      amountCents: 8000,
      plotId: null,
    });
    await as.manager('delete', `/expenses/${row.id}`).expect(204);
    await as.manager('delete', `/plots/${plotId}`).expect(204);
  });

  it('con la campaña cerrada no se tocan', async () => {
    const campaignId = await create('campaigns', { name: `Campaña ${unique()}`, startDate: '', endDate: '' });
    const plantingId = await create('plantings', { ...forms.planting, campaignId });
    const body = { ...forms.expense, plotId: forms.planting.plotId, plantingId };
    const noPlot = await as
      .manager('post', '/expenses')
      .send({ ...body, plotId: '' })
      .expect(422);
    expect(noPlot.body.fields.plotId).toBeTruthy();
    const id = await create('expenses', body);
    await as.manager('delete', `/plantings/${plantingId}`).expect(409);
    await as.manager('post', `/campaigns/${campaignId}/close`).expect(200);
    await as.manager('post', '/expenses').send(body).expect(409);
    await as.manager('put', `/expenses/${id}`).send(body).expect(409);
    await as.manager('delete', `/expenses/${id}`).expect(409);
    await as.owner('post', `/campaigns/${campaignId}/reopen`).expect(200);
    await as.manager('delete', `/expenses/${id}`).expect(204);
  });
});

describe('horas y resumen', () => {
  it('el precio de la hora se queda en cada labor y el de la empresa se aplica a lo que no tenía', async () => {
    const old = await work({ hours: '2', people: '3' }, 'worker');
    const watering = await work({ kind: 'riego', hours: '8' });
    await setHour('10');
    const list = async () => (await as.manager('get', '/activities?pageSize=100')).body as Page<ActivityView>;
    const cost = async (id: string) => (await list()).items.find((a) => a.id === id)!.cost!;
    expect(await cost(old.id)).toMatchObject({ hourCost: 10, labourCents: 6000 });
    // Las horas de un riego no son de trabajo, salvo que se les ponga precio.
    expect(await cost(watering.id)).toMatchObject({ hourCost: null, labourCents: 0 });
    await setHour('15');
    expect((await cost(old.id)).hourCost).toBe(10);
    const crew = await work({ hours: '1,5', hourCost: '20' });
    expect(crew.cost!.labourCents).toBe(3000);
    // Quien trabaja en el campo no puede fijar el precio, ni lo pierde al corregir su labor.
    const mine = await work({ hours: '1', hourCost: '99' }, 'worker');
    expect(mine.cost).toBeNull();
    expect((await cost(mine.id)).hourCost).toBe(15);
    await setHour('16');
    await as
      .worker('put', `/activities/${mine.id}`)
      .send({ ...forms.activity, hours: '2' })
      .expect(200);
    expect(await cost(mine.id)).toMatchObject({ hourCost: 15, labourCents: 3000 });
    expect((await as.worker('get', '/organization')).body.hourCost).toBeNull();
    expect((await as.manager('get', '/organization')).body.hourCost).toBe(16);
  });

  it('reparte por parcela y cultivo, y deja aparte lo general', async () => {
    const day = '2025-03-10';
    const period = '?from=2025-03-01&to=2025-03-31';
    const plotId = await newPlot();
    const plantingId = await create('plantings', { ...forms.planting, plotId });
    const itemId = await newItem();
    const unpriced = await newItem();
    await buy([line(itemId, '100', '0,5'), purchaseLine({ description: 'Portes', unitPrice: '12' })], {
      date: day,
    });
    await moveIt(unpriced, 'entrada', '5');
    const base = { plotId, date: day };
    await work({ ...base, plantingId, hours: '2', people: '2', hourCost: '10' });
    await work({ ...base, plantingId, hours: '', inputs: [{ itemId, lotId: '', quantity: '30' }] });
    await work({ ...base, hours: '', inputs: [{ itemId: unpriced, lotId: '', quantity: '1' }] });
    await create('expenses', { ...forms.expense, date: day, plotId, amount: '7,25' });
    await create('expenses', { ...forms.expense, date: day, category: 'seguros', amount: '100' });
    await create('expenses', { ...forms.expense, date: '2025-04-01', plotId, amount: '999' });
    await moveIt(itemId, 'salida', '4', { date: day });
    const summary = await costs(period);
    const mine = summary.rows.filter((r) => r.plotId === plotId);
    const amounts = Object.fromEntries(
      mine.map((r) => [r.crop, [r.labourCents, r.inputsCents, r.expensesCents, r.areaHa]]),
    );
    expect(amounts).toEqual({ Base: [4000, 1500, 0, 2], null: [0, 0, 725, 2] });
    expect(summary.general).toEqual([
      { kind: 'seguros', cents: 10_000 },
      { kind: 'compras', cents: 1200 },
      { kind: 'almacen', cents: 200 },
    ]);
    expect(summary.missing).toEqual({ activities: 0, items: [{ id: unpriced, name: expect.any(String) }] });
    expect((await costs('?from=2024-01-01&to=2024-12-31')).rows).toEqual([]);
    // Las cifras por meses salen del mismo cálculo.
    const { body } = await as.manager('get', `/figures${period}`).expect(200);
    const byMonth = (body as Figures).costs!.filter((c) => c.plotId === plotId || !c.plotId);
    expect(byMonth.map((c) => [c.month, c.kind, c.cents, !!c.cropId]).sort()).toEqual([
      ['2025-03', 'expenses', 11_400, false],
      ['2025-03', 'expenses', 725, false],
      ['2025-03', 'inputs', 1500, true],
      ['2025-03', 'labour', 4000, true],
    ]);
  });
});

describe('cifras de proveedores', () => {
  it('suman compras recibidas y gastos, y dicen qué se compró', async () => {
    const [own, itemId] = [await newSupplier(), await newItem()];
    const more = { supplierId: own, date: '2026-01-10' };
    await buy([line(itemId, '10', '2'), purchaseLine({ description: 'Portes', unitPrice: '5' })], more);
    await send(form([line(itemId, '3', '2')], { ...more, receive: false })).expect(201);
    await as
      .manager('post', '/expenses')
      .send({ ...forms.expense, supplierId: own, date: '2026-01-20', amount: '30', category: 'agua' })
      .expect(201);
    const url = '/suppliers/figures?from=2026-01-01&to=2026-01-31';
    const { months, things } = (await as.manager('get', url).expect(200)).body as SupplierFigures;
    expect(months.filter((m) => m.supplierId === own)).toMatchObject([
      { month: '2026-01', purchases: 1, boughtCents: 2500, expenses: 1, spentCents: 3000 },
    ]);
    expect(
      things.filter((t) => t.supplierId === own).map((t) => [t.kind, t.itemId, t.quantity, t.cents]),
    ).toEqual([
      ['compra', itemId, 10, 2000],
      ['compra', null, 1, 500],
      ['gasto', null, 1, 3000],
    ]);
    await as.sales('get', url).expect(403);
  });
});
