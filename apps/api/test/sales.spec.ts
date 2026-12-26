import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  type CustomerView,
  type Figures,
  type ItemView,
  type LotView,
  type MovementView,
  type OrderDetail,
  type OrderFigures,
  type OrderView,
  type Page,
  ROLES,
} from '@mowapp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, orderLine, samples, start, tenant, unique } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let org: Awaited<ReturnType<typeof tenant>>;
const as = {} as Record<(typeof ROLES)[number], Awaited<ReturnType<typeof login>>['call']>;
const forms = samples('', '');
let customerId: string;

beforeAll(async () => {
  ({ app, db } = await start());
  org = await tenant(db, [...ROLES]);
  for (const p of org.people) as[p.role] = (await login(app, p.email)).call;
  customerId = await newCustomer();
});
afterAll(async () => {
  await org.remove();
  await app.close();
});

const newCustomer = async (more: object = {}): Promise<string> =>
  (
    await as
      .sales('post', '/customers')
      .send({ ...forms.customer, name: `Cliente ${unique()}`, ...more })
      .expect(201)
  ).body.id;
/** Artículo con existencias. Con `lots`, repartidas en esos lotes. */
async function stocked(quantity: string, lots: string[] = []) {
  const body = { ...forms.item, name: `Artículo ${unique()}`, trackLots: lots.length > 0 };
  const { id } = (await as.manager('post', '/items').send(body).expect(201)).body as ItemView;
  for (const lotCode of lots.length ? lots : ['']) await enter(id, quantity, lotCode);
  return id;
}
const enter = (itemId: string, quantity: string, lotCode = '') =>
  as
    .manager('post', '/movements')
    .send({ ...forms.movement, itemId, quantity, lotCode })
    .expect(201);
const take = (itemId: string, quantity: string, more: object = {}) =>
  as.manager('post', '/movements').send({ ...forms.movement, itemId, kind: 'salida', quantity, ...more });
const read = async (id: string) => (await as.viewer('get', `/items/${id}`).expect(200)).body as ItemView;
const lotOf = async (id: string, code: string) => (await read(id)).lots.find((l) => l.code === code)!;
const stock = async (id: string) => {
  const { quantity, reserved } = await read(id);
  return [quantity, reserved];
};
const line = (itemId: string, quantity: string, more: object = {}) =>
  orderLine({ itemId, quantity, ...more });
const form = (lines: object[], more: object = {}) => ({
  ...forms.order,
  key: randomUUID(),
  customerId,
  lines,
  ...more,
});
const send = (lines: object[], more: object = {}) => as.sales('post', '/orders').send(form(lines, more));
const sell = async (lines: object[], more: object = {}) =>
  (await send(lines, { confirm: true, ...more }).expect(201)).body as OrderDetail;
const act = (id: string, what: string, body: object = {}) =>
  as.sales('post', `/orders/${id}/${what}`).send(body);
const deliver = (id: string) => act(id, 'deliver', { date: '2026-01-14' });
const pay = (id: string, amount: string, more: object = {}) =>
  act(id, 'payments', { ...forms.payment, key: randomUUID(), amount, ...more });
const giveBack = (id: string, lines: [string, string][], more: object = {}) =>
  act(id, 'returns', {
    key: randomUUID(),
    date: '2026-01-15',
    reason: '',
    lines: lines.map(([lineId, quantity]) => ({ lineId, quantity })),
    ...more,
  });
const open = async (id: string) => (await as.sales('get', `/orders/${id}`).expect(200)).body as OrderDetail;
const statuses = (all: { status: number }[]) => all.map((r) => r.status).sort();

/** Existencias = suma de movimientos; reservado = suma de pedidos confirmados. En el artículo y en cada lote. */
async function balanced(itemId: string) {
  const include = {
    movements: true,
    orderLines: { where: { order: { status: 'confirmed' } } },
  } as const;
  const item = await db.inventoryItem.findUniqueOrThrow({
    where: { id: itemId },
    include: { ...include, lots: { include } },
  });
  const thousandths = (list: { toNumber(): number }[]) =>
    list.reduce((total, n) => total + Math.round(n.toNumber() * 1000), 0);
  for (const row of [item, ...item.lots]) {
    const [quantity, reserved] = [thousandths([row.quantity]), thousandths([row.reserved])];
    expect(quantity).toBe(thousandths(row.movements.map((m) => m.delta)));
    expect(reserved).toBe(thousandths(row.orderLines.map((l) => l.quantity)));
    expect(quantity).toBeGreaterThanOrEqual(reserved);
    expect(reserved).toBeGreaterThanOrEqual(0);
  }
}
/** Los importes guardados en el pedido son la suma de sus líneas, devoluciones y cobros. */
async function settled(id: string) {
  const order = await db.salesOrder.findUniqueOrThrow({
    where: { id },
    include: {
      lines: true,
      payments: { where: { cancelledAt: null } },
      returns: { where: { cancelledAt: null }, include: { lines: true } },
    },
  });
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const returned = sum(order.returns.flatMap((r) => r.lines.map((l) => l.amountCents)));
  expect(order.returnedCents).toBe(returned);
  expect(order.totalCents).toBe(sum(order.lines.map((l) => l.totalCents)) - returned);
  expect(order.paidCents).toBe(sum(order.payments.map((p) => p.amountCents)));
}

describe('clientes', () => {
  it('se crean, se corrigen, se archivan y se borran si no tienen pedidos', async () => {
    const id = await newCustomer({ taxId: 'B00000000', email: 'COMPRAS@Ejemplo.test', address: 'Calle 1' });
    const get = async () => (await as.sales('get', `/customers/${id}`).expect(200)).body as CustomerView;
    expect(await get()).toMatchObject({ taxId: 'B00000000', email: 'compras@ejemplo.test', orders: 0 });
    const wrong = await as
      .sales('patch', `/customers/${id}`)
      .send({ ...forms.customer, email: 'no es un correo' })
      .expect(422);
    expect(wrong.body.fields.email).toBe('Escribe un correo válido');
    await as
      .sales('patch', `/customers/${id}`)
      .send({ ...forms.customer, name: 'Otro nombre' })
      .expect(200);
    expect(await get()).toMatchObject({ name: 'Otro nombre', email: null });

    await as.sales('post', `/customers/${id}/archive`).expect(200);
    const refused = await send([orderLine({ description: 'X' })], { customerId: id }).expect(422);
    expect(refused.body.fields.customerId).toBeTruthy();
    await as.sales('post', `/customers/${id}/restore`).expect(200);
    const { id: orderId } = (await send([orderLine({ description: 'X' })], { customerId: id })).body;
    await as.sales('delete', `/customers/${id}`).expect(409);
    await as.sales('delete', `/orders/${orderId}`).expect(204);
    await as.sales('delete', `/customers/${id}`).expect(204);
  });

  it('su saldo suma lo confirmado y entregado, no los borradores ni lo anulado', async () => {
    const id = await newCustomer();
    const lines = [orderLine({ description: 'Leña', quantity: '2', unitPrice: '50' })];
    await send(lines, { customerId: id }).expect(201);
    const cancelled = await sell(lines, { customerId: id });
    await act(cancelled.id, 'cancel').expect(200);
    const order = await sell(lines, { customerId: id });
    await pay(order.id, '30,5').expect(201);
    const { body } = await as.sales('get', `/customers/${id}`);
    expect(body).toMatchObject({ orders: 3, soldCents: 10_000, paidCents: 3050 });
  });

  it('solo los ven y los cambian propietario, gestión y ventas', async () => {
    for (const role of ['worker', 'viewer'] as const) {
      for (const path of ['/customers', '/orders', `/customers/${customerId}`])
        await as[role]('get', path).expect(403);
      await as[role]('post', '/orders').send(form([])).expect(403);
    }
    for (const role of ['owner', 'manager', 'sales'] as const) await as[role]('get', '/orders').expect(200);
  });
});

describe('pedidos', () => {
  it('un borrador no reserva; confirmar reserva, entregar descuenta y deshacer lo devuelve', async () => {
    const id = await stocked('10');
    const draft = (await send([line(id, '4', { unitPrice: '0,215' })]).expect(201)).body as OrderDetail;
    expect([draft.status, draft.totalCents, draft.lines[0]!.unit]).toEqual(['draft', 86, 'kg']);
    expect(await stock(id)).toEqual([10, 0]);

    await act(draft.id, 'confirm').expect(200);
    expect(await stock(id)).toEqual([10, 4]);
    // Lo reservado no se puede gastar en otra cosa.
    const short = await take(id, '7').expect(422);
    expect(short.body.fields.quantity).toBe('Solo quedan 6 kg libres: 4 kg están en pedidos confirmados');
    await take(id, '3', { kind: 'ajuste', reason: 'Recuento' }).expect(422);
    await take(id, '6').expect(201);

    const sent = (await deliver(draft.id).expect(200)).body as OrderDetail;
    expect([sent.status, sent.deliveredAt]).toEqual(['delivered', '2026-01-14']);
    expect(await stock(id)).toEqual([0, 0]);
    const page = (await as.manager('get', `/movements?itemId=${id}`)).body as Page<MovementView>;
    const out = page.items.find((m) => m.orderId === draft.id)!;
    expect([out.delta, out.reason, out.reversible]).toEqual([-4, `Pedido ${draft.number}`, false]);
    await as.manager('post', `/movements/${out.id}/reverse`).expect(409);
    const seen = (await as.worker('get', `/movements?itemId=${id}`)).body as Page<MovementView>;
    expect(seen.items.every((m) => m.customer === null && m.orderId === null)).toBe(true);

    await act(draft.id, 'undo-delivery').expect(200);
    expect(await stock(id)).toEqual([4, 4]);
    await act(draft.id, 'cancel').expect(200);
    expect(await stock(id)).toEqual([4, 0]);
    for (const what of ['confirm', 'deliver', 'undo-delivery', 'cancel'])
      await act(draft.id, what, { date: '2026-01-14' }).expect(409);
    await balanced(id);
  });

  it('vende artículos con lote, sin lote y conceptos sueltos en el mismo pedido', async () => {
    const [loose, tracked] = [await stocked('5'), await stocked('5', ['TOM-01', 'TOM-02'])];
    const lotId = (await lotOf(tracked, 'TOM-01')).id;
    const missing = await send([line(loose, '1'), line(tracked, '3')], { confirm: true }).expect(422);
    expect(Object.keys(missing.body.fields)).toEqual(['lines.1.lotId']);
    expect(await stock(loose)).toEqual([5, 0]);

    const order = await sell([
      line(loose, '2', { unitPrice: '1,5' }),
      line(tracked, '3', { lotId, unitPrice: '2,5' }),
      orderLine({ description: 'Reparto', unitPrice: '1' }),
    ]);
    expect(order.totalCents).toBe(300 + 750 + 100);
    expect(order.lines.map((l) => l.lot)).toEqual([null, 'TOM-01', null]);
    expect((await lotOf(tracked, 'TOM-01')).reserved).toBe(3);
    await deliver(order.id).expect(200);
    expect([await stock(loose), await stock(tracked)]).toEqual([
      [3, 0],
      [7, 0],
    ]);
    expect((await lotOf(tracked, 'TOM-01')).quantity).toBe(2);

    // El mismo lote en dos líneas: cuentan juntas.
    const twice = [line(tracked, '1,5', { lotId }), line(tracked, '1,5', { lotId })];
    const before = await db.salesOrder.count({ where: { organizationId: org.id } });
    const over = await send(twice, { confirm: true }).expect(422);
    expect(Object.keys(over.body.fields)).toEqual(['lines.1.quantity']);
    expect(await db.salesOrder.count({ where: { organizationId: org.id } })).toBe(before);
    for (const id of [loose, tracked]) await balanced(id);
  });

  it('corregir uno confirmado ajusta su reserva, también si ya la tenía casi toda', async () => {
    const [a, b] = [await stocked('10'), await stocked('10')];
    const order = await sell([line(a, '8')]);
    const put = (lines: object[]) => as.sales('put', `/orders/${order.id}`).send(form(lines));
    expect((await put([line(a, '10'), line(b, '1')]).expect(200)).body.status).toBe('confirmed');
    expect([await stock(a), await stock(b)]).toEqual([
      [10, 10],
      [10, 1],
    ]);
    const over = await put([line(a, '10,001')]).expect(422);
    expect(over.body.fields['lines.0.quantity']).toContain('Solo quedan 10 kg');
    expect(await stock(a)).toEqual([10, 10]);
    await put([line(b, '2')]).expect(200);
    expect([await stock(a), await stock(b)]).toEqual([
      [10, 0],
      [10, 2],
    ]);
    await deliver(order.id).expect(200);
    await put([line(b, '1')]).expect(409);
    const patched = await as
      .sales('patch', `/orders/${order.id}`)
      .send({ dueAt: '2026-02-10', notes: 'Paga a 30 días' })
      .expect(200);
    expect([patched.body.dueAt, patched.body.notes]).toEqual(['2026-02-10', 'Paga a 30 días']);
    await as.sales('patch', `/orders/${order.id}`).send({ dueAt: '2025-01-01', notes: '' }).expect(422);
    await as.sales('delete', `/orders/${order.id}`).expect(409);
    for (const id of [a, b]) await balanced(id);
  });

  it('reintentar con la misma clave no duplica, y con otros datos se rechaza', async () => {
    const id = await stocked('5');
    const body = form([line(id, '3')], { confirm: true });
    const post = (more: object = {}) => as.sales('post', '/orders').send({ ...body, ...more });
    const all = await Promise.all([post(), post(), post(), post()]);
    expect(statuses(all)).toEqual([201, 201, 201, 201]);
    expect(new Set(all.map((r) => r.body.id)).size).toBe(1);
    expect(await stock(id)).toEqual([5, 3]);
    await post({ lines: [line(id, '1')] }).expect(409);
    // El reintento tampoco gasta números.
    const next = await sell([orderLine({ description: 'Otro' })]);
    expect(next.number).toBe(all[0]!.body.number + 1);
  });

  it('un artículo con pedidos no se borra ni cambia de unidad', async () => {
    const item = { ...forms.item, name: `Sin mover ${unique()}` };
    const { id } = (await as.manager('post', '/items').send(item).expect(201)).body;
    await send([line(id, '1')]).expect(201);
    expect((await read(id)).used).toBe(true);
    await as.manager('delete', `/items/${id}`).expect(409);
    await as
      .manager('patch', `/items/${id}`)
      .send({ ...item, unit: 'l' })
      .expect(422);
  });

  it('se buscan por cliente o número y se filtran por estado, fecha y cobro', async () => {
    const buyer = await newCustomer({ name: `Frutería ${unique()}` });
    const lines = [orderLine({ description: 'Cesta', unitPrice: '10' })];
    const due = { dueAt: '2026-01-20', customerId: buyer };
    await send(lines, { customerId: buyer }).expect(201);
    const late = await sell(lines, due);
    const paid = await sell(lines, { ...due, date: '2026-01-05' });
    await pay(paid.id, '10').expect(201);
    const waiting = await sell(lines, { ...due, dueAt: '2999-01-01' });
    const list = async (query: string) => {
      const { body } = await as.sales('get', `/orders?customerId=${buyer}&${query}`).expect(200);
      return (body as Page<OrderView>).items.map((o) => o.id);
    };
    expect(await list('')).toHaveLength(4);
    expect(await list('status=draft')).toHaveLength(1);
    expect(await list('payment=pending&sort=due')).toEqual([late.id, waiting.id]);
    expect(await list('payment=overdue')).toEqual([late.id]);
    expect(await list(`q=${paid.number}&to=2026-01-06`)).toEqual([paid.id]);
    expect(await list('q=fruter%C3%ADa&from=2026-01-06&status=confirmed')).toHaveLength(2);
  });
});

describe('a la vez', () => {
  it('veinte pedidos sobre lo mismo: solo se confirman los que caben', async () => {
    const id = await stocked('10', ['A']);
    const lotId = (await lotOf(id, 'A')).id;
    const all = await Promise.all(
      Array.from({ length: 20 }, () => send([line(id, '1', { lotId })], { confirm: true })),
    );
    expect(statuses(all)).toEqual([...Array(10).fill(201), ...Array(10).fill(422)]);
    expect(await stock(id)).toEqual([10, 10]);
    await balanced(id);
    const sent = await Promise.all(
      all.filter((r) => r.status === 201).flatMap((r) => [deliver(r.body.id), deliver(r.body.id)]),
    );
    expect(statuses(sent)).toEqual([...Array(10).fill(200), ...Array(10).fill(409)]);
    expect(await stock(id)).toEqual([0, 0]);
    await balanced(id);
  }, 60_000);

  it('confirmar, gastar a mano y usar en una labor compiten por las mismas existencias', async () => {
    const id = await stocked('6');
    const plot = await db.plot.create({ data: { organizationId: org.id, name: `Base ${unique()}` } });
    const drafts = await Promise.all(Array.from({ length: 5 }, () => send([line(id, '1')])));
    const work = { ...samples(plot.id, '').activity, inputs: [{ itemId: id, lotId: '', quantity: '1' }] };
    const all = await Promise.all([
      ...drafts.map((d) => act(d.body.id, 'confirm')),
      ...Array.from({ length: 5 }, () => take(id, '1')),
      ...Array.from({ length: 5 }, () => as.worker('post', '/activities').send(work)),
    ]);
    expect(all.filter((r) => r.status < 300)).toHaveLength(6);
    expect(all.filter((r) => r.status === 422)).toHaveLength(9);
    const [quantity, reserved] = await stock(id);
    expect(quantity).toBe(reserved);
    await balanced(id);
  }, 60_000);

  it('entregar, anular y corregir el mismo pedido no descuadra nada', async () => {
    const [a, b] = [await stocked('20'), await stocked('20')];
    for (let i = 0; i < 4; i++) {
      const { id } = await sell([line(a, '2'), line(b, '1')]);
      const all = await Promise.all([
        deliver(id),
        act(id, 'cancel'),
        as.sales('put', `/orders/${id}`).send(form([line(b, '3'), line(a, '1')])),
        deliver(id),
      ]);
      expect(all.every((r) => [200, 409].includes(r.status))).toBe(true);
      expect(['delivered', 'cancelled']).toContain((await open(id)).status);
      await settled(id);
      for (const item of [a, b]) await balanced(item);
    }
  }, 60_000);

  it('pedidos con los mismos artículos en distinto orden no se bloquean entre sí', async () => {
    const [a, b] = [await stocked('5'), await stocked('5')];
    const all = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        send(
          (i % 2 ? [a, b] : [b, a]).map((id) => line(id, '1')),
          { confirm: true },
        ),
      ),
    );
    expect(statuses(all)).toEqual([...Array(5).fill(201), ...Array(5).fill(422)]);
    const numbers = all.filter((r) => r.status === 201).map((r) => r.body.number);
    expect(new Set(numbers).size).toBe(5);
    for (const id of [a, b]) await balanced(id);
  }, 60_000);

  it('cobros y devoluciones simultáneos no pasan de lo que hay', async () => {
    const id = await stocked('10');
    const order = await sell([line(id, '3', { unitPrice: '10' })]);
    const paid = await Promise.all(Array.from({ length: 6 }, () => pay(order.id, '10')));
    expect(statuses(paid)).toEqual([201, 201, 201, 422, 422, 422]);
    await deliver(order.id).expect(200);
    const lineId = order.lines[0]!.id;
    const back = await Promise.all(Array.from({ length: 5 }, () => giveBack(order.id, [[lineId, '1']])));
    expect(statuses(back)).toEqual([201, 201, 201, 422, 422]);
    expect(await stock(id)).toEqual([10, 0]);
    await settled(order.id);
    await balanced(id);
  }, 60_000);
});

describe('devoluciones', () => {
  it('vuelven a su lote, rebajan el pedido y se pueden anular', async () => {
    const id = await stocked('10', ['L-1']);
    const lot = await lotOf(id, 'L-1');
    const order = await sell([
      line(id, '3', { lotId: lot.id, unitPrice: '3,3333' }),
      orderLine({ description: 'Reparto', unitPrice: '5' }),
    ]);
    const [goods, service] = order.lines.map((l) => l.id) as [string, string];
    await giveBack(order.id, [[goods, '1']]).expect(409);
    await deliver(order.id).expect(200);
    const over = await giveBack(order.id, [[goods, '3,001']]).expect(422);
    expect(over.body.fields['lines.0.quantity']).toBe('Solo quedan 3 kg por devolver');
    await giveBack(order.id, [[goods, '']]).expect(422);

    // Por partes, la suma de lo devuelto es exactamente el importe de la línea.
    for (const quantity of ['1', '1', '1'])
      await giveBack(order.id, [
        [goods, quantity],
        [service, ''],
      ]).expect(201);
    const full = await open(order.id);
    expect([full.totalCents, full.returnedCents, full.lines[0]!.returned]).toEqual([500, 1000, 3]);
    expect(await stock(id)).toEqual([10, 0]);
    await giveBack(order.id, [[goods, '1']]).expect(422);
    await act(order.id, 'undo-delivery').expect(409);

    // La devolución no cuenta como producto que entra por primera vez.
    const { body } = await as.sales('get', `/lots/${lot.id}`);
    expect([(body as LotView).entered, body.quantity]).toEqual([10, 10]);

    const undo = () => as.sales('post', `/returns/${full.returns[0]!.id}/cancel`);
    expect(statuses(await Promise.all([undo(), undo()]))).toEqual([200, 409]);
    expect(await stock(id)).toEqual([9, 0]);
    await settled(order.id);
    await take(id, '9', { lotId: lot.id }).expect(201);
    const spent = await as.sales('post', `/returns/${full.returns[1]!.id}/cancel`).expect(409);
    expect(spent.body.message).toContain('solo quedan 0 kg');
    await balanced(id);
  });

  it('tras anularla se puede deshacer la entrega y corregir el pedido', async () => {
    const id = await stocked('10');
    const order = await sell([line(id, '4')]);
    await deliver(order.id).expect(200);
    const back = (await giveBack(order.id, [[order.lines[0]!.id, '4']]).expect(201)).body as OrderDetail;
    await as.sales('post', `/returns/${back.returns[0]!.id}/cancel`).expect(200);
    await act(order.id, 'undo-delivery').expect(200);
    const put = await as
      .sales('put', `/orders/${order.id}`)
      .send(form([line(id, '1')]))
      .expect(200);
    expect(put.body.returns[0]).toMatchObject({ cancelled: true, lines: [{ quantity: 4, unit: 'kg' }] });
    await deliver(order.id).expect(200);
    expect(await stock(id)).toEqual([9, 0]);
    await settled(order.id);
    await balanced(id);
  });

  it('no devuelve a un artículo archivado', async () => {
    const id = await stocked('2');
    const order = await sell([line(id, '2')]);
    await deliver(order.id).expect(200);
    await as.manager('post', `/items/${id}/archive`).expect(200);
    const res = await giveBack(order.id, [[order.lines[0]!.id, '1']]).expect(409);
    expect(res.body.message).toContain('está archivado');
    await act(order.id, 'undo-delivery').expect(409);
  });
});

describe('cobros', () => {
  const lines = [orderLine({ description: 'Tomates', quantity: '2', unitPrice: '5' })];

  it('admite parciales sin pasar del total, y un reintento no cobra dos veces', async () => {
    const draft = (await send(lines)).body as OrderDetail;
    await pay(draft.id, '1').expect(409);
    const order = await sell(lines);
    const key = randomUUID();
    for (let i = 0; i < 2; i++)
      expect((await pay(order.id, '4', { key }).expect(201)).body.paidCents).toBe(400);
    await pay(order.id, '3', { key }).expect(409);
    const over = await pay(order.id, '7').expect(422);
    expect(over.body.fields.amount).toMatch(/^Solo faltan por cobrar 6,00/);
    const full = (await pay(order.id, '6', { method: 'bizum' }).expect(201)).body as OrderDetail;
    expect([full.paidCents, full.payments.length]).toEqual([1000, 2]);
    await act(order.id, 'cancel').expect(409);

    const first = full.payments.find((p) => p.amountCents === 400)!;
    const undo = () => as.sales('post', `/payments/${first.id}/cancel`);
    expect(statuses(await Promise.all([undo(), undo()]))).toEqual([200, 409]);
    const after = await open(order.id);
    expect([after.paidCents, after.payments.filter((p) => p.cancelled).length]).toEqual([600, 1]);
    await settled(order.id);
  });

  it('si se devuelve algo ya cobrado, se puede anotar el dinero devuelto', async () => {
    const order = await sell(lines);
    await pay(order.id, '10').expect(201);
    await pay(order.id, '1', { refund: true }).expect(422);
    await deliver(order.id).expect(200);
    await giveBack(order.id, [[order.lines[0]!.id, '1']]).expect(201);
    await pay(order.id, '5,01', { refund: true }).expect(422);
    const { body } = await pay(order.id, '5', { refund: true }).expect(201);
    expect([body.totalCents, body.paidCents]).toEqual([500, 500]);
    const charge = (body as OrderDetail).payments.find((p) => p.amountCents === 1000)!;
    await as.sales('post', `/payments/${charge.id}/cancel`).expect(409);
    await settled(order.id);
  });
});

describe('cifras', () => {
  it('separa las ventas por fechas y suma todo lo pendiente', async () => {
    const team = await tenant(db);
    const call = (await login(app, team.people[0]!.email)).call;
    const buyer = (await call('post', '/customers').send(forms.customer).expect(201)).body.id;
    const add = (date: string, dueAt: string, confirm = true) =>
      call('post', '/orders')
        .send({ ...forms.order, key: randomUUID(), customerId: buyer, date, dueAt, confirm })
        .expect(201);
    await add('2020-03-01', '2020-04-01');
    await add('2026-03-01', '');
    await add('2026-03-02', '', false);
    const read = async (from: string, to: string) =>
      (await call('get', `/figures?from=${from}&to=${to}`).expect(200)).body as Figures;
    const now = await read('2026-01-01', '2026-12-31');
    expect(now.owed).toEqual({ pendingCents: 200, overdueCents: 100 });
    const loose = { plotId: null, farmId: null, cropId: null, paidCents: 0, pendingCents: 100 };
    expect(now.sales).toEqual([{ ...loose, month: '2026-03' }]);
    expect((await read('2020-01-01', '2020-03-01')).sales).toEqual([{ ...loose, month: '2020-03' }]);
    expect((await read('2020-01-01', '2020-02-29')).sales).toEqual([]);
    await call('get', '/figures?from=2020-01-01').expect(422);
    await team.remove();
  });

  it('cada venta va a la parcela donde se cosechó el lote', async () => {
    const team = await tenant(db);
    const call = (await login(app, team.people[0]!.email)).call;
    const add = async (path: string, body: object) =>
      (await call('post', `/${path}`).send(body).expect(201)).body as { id: string };
    const farm = (await add('farms', { ...forms.farm, name: 'Alta' })).id;
    const plots = [];
    for (const [name, farmId] of [
      ['Una', farm],
      ['Otra', ''],
    ])
      plots.push((await add('plots', { ...forms.plot, name, farmId })).id);
    const [una, otra] = plots as [string, string];
    const crop = (await add('crops', { ...forms.crop, name: 'Romero' })).id;
    const planting = (await add('plantings', { ...forms.planting, plotId: una, cropId: crop })).id;
    const item = (await add('items', { ...forms.item, name: 'Miel', trackLots: true, category: 'cosecha' }))
      .id;
    // De un mismo lote, 3 kg salen de una parcela y 1 kg de la otra.
    for (const [plotId, quantity] of [
      [una, '3'],
      [otra, '1'],
    ])
      await add('activities', {
        ...forms.activity,
        kind: 'cosecha',
        plotId,
        plantingId: plotId === una ? planting : '',
        date: '2026-02-10',
        hours: '1',
        people: '2',
        quantity,
        unit: 'kg',
        entry: { itemId: item, quantity, lotCode: 'M-1', expiresAt: '' },
      });
    // Las cajas no se suman a los kilos.
    await add('activities', {
      ...forms.activity,
      kind: 'cosecha',
      plotId: una,
      plantingId: planting,
      date: '2026-02-11',
      hours: '1',
      quantity: '9',
      unit: 'cajas',
    });
    const customer = (await add('customers', forms.customer)).id;
    const lots = (await call('get', `/items/${item}`)).body.lots as { id: string }[];
    const order = (await add('orders', {
      ...forms.order,
      key: randomUUID(),
      customerId: customer,
      date: '2026-03-01',
      confirm: true,
      lines: [
        orderLine({ itemId: item, lotId: lots[0]!.id, quantity: '2', unitPrice: '5,005' }),
        orderLine({ description: 'Reparto', unitPrice: '5' }),
      ],
    })) as OrderDetail;
    await call('post', `/orders/${order.id}/payments`)
      .send({ ...forms.payment, key: randomUUID(), amount: '7,51' })
      .expect(201);
    const { sales, work } = (await call('get', '/figures?from=2026-02-01&to=2026-03-31').expect(200))
      .body as Figures;
    const total = (plotId: string | null) => {
      const row = sales!.find((s) => s.plotId === plotId)!;
      return [row.farmId, row.paidCents + row.pendingCents];
    };
    // 10,01 € repartidos por kilos, sin perder un céntimo.
    expect([total(una), total(otra), total(null)]).toEqual([
      [farm, 751],
      [null, 250],
      [null, 500],
    ]);
    expect(sales!.reduce((s, r) => s + r.paidCents, 0)).toBe(751);
    // La venta y la cosecha llegan también al cultivo del lote.
    expect(sales!.filter((s) => s.cropId).map((s) => [s.cropId, s.plotId])).toEqual([[crop, una]]);
    const ofCrop = (await call('get', `/activities?cropId=${crop}`).expect(200)).body;
    expect([ofCrop.total, ofCrop.items[0].plotId]).toEqual([2, una]);
    expect((await call('get', `/plantings?cropId=${crop}`).expect(200)).body).toHaveLength(1);
    const done = (plotId: string) => {
      const row = work.find((w) => w.plotId === plotId)!;
      return [row.month, row.kind, row.count, row.minutes, row.harvestKg];
    };
    expect([done(una), done(otra)]).toEqual([
      ['2026-02', 'cosecha', 2, 180, 3],
      ['2026-02', 'cosecha', 1, 120, 1],
    ]);
    await team.remove();
  });

  it('una línea sin lote puede ir a una parcela, y se cambia aunque esté entregado', async () => {
    const team = await tenant(db);
    const other = await tenant(db);
    const call = (await login(app, team.people[0]!.email)).call;
    const foreign = (await login(app, other.people[0]!.email)).call;
    const buyer = (await call('post', '/customers').send(forms.customer).expect(201)).body.id;
    const plot = (await call('post', '/plots').send(forms.plot).expect(201)).body.id as string;
    const strange = (await foreign('post', '/plots').send(forms.plot).expect(201)).body.id as string;
    const place = (plotId: string) =>
      call('post', '/orders').send({
        ...forms.order,
        key: randomUUID(),
        customerId: buyer,
        date: '2026-03-01',
        confirm: true,
        lines: [orderLine({ description: 'Leña', unitPrice: '5', plotId })],
      });
    await place(strange).expect(422);
    const order = (await place(plot).expect(201)).body as OrderDetail;
    expect(order.lines[0]!.plotId).toBe(plot);
    const sold = async () =>
      ((await call('get', '/figures?from=2026-03-01&to=2026-03-31').expect(200)).body as Figures).sales!.map(
        (s) => [s.plotId, s.pendingCents],
      );
    expect(await sold()).toEqual([[plot, 500]]);
    // Con ventas no se borra: se perdería de dónde salieron.
    await call('delete', `/plots/${plot}`).expect(409);
    await call('post', `/orders/${order.id}/deliver`).send({ date: '2026-03-02' }).expect(200);
    const move = (plotId: string) =>
      call('patch', `/orders/${order.id}`).send({
        dueAt: '',
        notes: '',
        plots: [{ lineId: order.lines[0]!.id, plotId }],
      });
    await move(strange).expect(422);
    await move('').expect(200);
    expect(await sold()).toEqual([[null, 500]]);
    await team.remove();
    await other.remove();
  });

  it('no enseña las ventas a quien no puede verlas', async () => {
    const { body } = await as.worker('get', '/figures?from=2026-01-01&to=2026-12-31').expect(200);
    expect([body.sales, body.costs, body.owed]).toEqual([null, null, null]);
  });
});

describe('cifras de ventas', () => {
  it('suman por mes, cliente y producto, sin lo devuelto ni los borradores', async () => {
    const itemId = await stocked('20');
    const buyer = await newCustomer();
    const more = { customerId: buyer, date: '2026-01-10', dueAt: '' };
    const order = await sell([line(itemId, '4', { unitPrice: '10' })], more);
    await sell([line(itemId, '1', { unitPrice: '10' })], more);
    await send([line(itemId, '9', { unitPrice: '10' })], more).expect(201);
    await deliver(order.id).expect(200);
    await pay(order.id, '15').expect(201);
    await giveBack(order.id, [[order.lines[0]!.id, '1']]).expect(201);
    const url = '/orders/figures?from=2026-01-01&to=2026-01-31';
    const { orders, products } = (await as.sales('get', url).expect(200)).body as OrderFigures;
    expect(orders.filter((o) => o.customerId === buyer)).toMatchObject([
      { month: '2026-01', orders: 2, paidCents: 1500, pendingCents: 2500 },
    ]);
    expect(products.filter((p) => p.customerId === buyer)).toMatchObject([
      { itemId, quantity: 4, cents: 4000 },
    ]);
    await as.worker('get', url).expect(403);
  });
});
