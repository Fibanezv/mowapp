import type { INestApplication } from '@nestjs/common';
import {
  type ItemView,
  type LotView,
  type MovementView,
  type Page,
  ROLES,
  type StockFigure,
} from '@mowapp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, samples, start, tenant, unique } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let org: Awaited<ReturnType<typeof tenant>>;
const as = {} as Record<(typeof ROLES)[number], Awaited<ReturnType<typeof login>>['call']>;
let forms: ReturnType<typeof samples>;

beforeAll(async () => {
  ({ app, db } = await start());
  org = await tenant(db, [...ROLES]);
  for (const p of org.people) as[p.role] = (await login(app, p.email)).call;
  const plotId = await create('plots', { ...samples('', '').plot, name: 'Base' });
  const cropId = await create('crops', { ...samples('', '').crop, name: 'Base' });
  forms = samples(plotId, cropId);
});
afterAll(async () => {
  await org.remove();
  await app.close();
});

const create = async (path: string, body: object): Promise<string> =>
  (await as.manager('post', `/${path}`).send(body).expect(201)).body.id;
const newItem = (more: object = {}) =>
  create('items', { ...forms.item, name: `Artículo ${unique()}`, ...more });
const post = (itemId: string, more: object) =>
  as.manager('post', '/movements').send({ ...forms.movement, itemId, ...more });
const enter = async (itemId: string, quantity: string, more: object = {}) =>
  (await post(itemId, { quantity, ...more }).expect(201)).body as MovementView;
const read = async (id: string) => (await as.viewer('get', `/items/${id}`).expect(200)).body as ItemView;
const left = async (id: string) => (await read(id)).quantity;
const reverse = (id: string) => as.manager('post', `/movements/${id}/reverse`);

/** El saldo guardado y el de cada lote tienen que ser la suma exacta de sus movimientos. */
async function balanced(itemId: string) {
  const item = await db.inventoryItem.findUniqueOrThrow({
    where: { id: itemId },
    include: { movements: true, lots: { include: { movements: true } } },
  });
  for (const row of [item, ...item.lots]) {
    const total = row.movements.reduce((sum, m) => sum + Math.round(m.delta.toNumber() * 1000), 0);
    expect(Math.round(row.quantity.toNumber() * 1000)).toBe(total);
    expect(total).toBeGreaterThanOrEqual(0);
  }
}

describe('artículos', () => {
  it('se crean, se corrigen y se borran si no se han usado', async () => {
    const id = await newItem({ min: '2,5', unitCost: '0,385' });
    const item = (await as.manager('get', `/items/${id}`)).body as ItemView;
    expect([item.min, item.unitCost, item.used]).toEqual([2.5, 0.385, false]);
    expect((await read(id)).unitCost).toBeNull();
    const changed = { ...forms.item, name: `Otro ${unique()}`, unit: 'l', trackLots: true };
    await as.manager('patch', `/items/${id}`).send(changed).expect(200);
    await as.manager('post', '/items').send(changed).expect(409);
    await as.manager('delete', `/items/${id}`).expect(204);
  });

  it('con movimientos no cambia de unidad ni se borra, y solo se archiva vacío', async () => {
    const id = await newItem();
    await enter(id, '5');
    const patch = (more: object) =>
      as.manager('patch', `/items/${id}`).send({ ...forms.item, name: `Usado ${unique()}`, ...more });
    expect((await patch({ unit: 'l' }).expect(422)).body.fields.unit).toBeTruthy();
    expect((await patch({ trackLots: true }).expect(422)).body.fields.trackLots).toBeTruthy();
    await patch({ unit: 'Kg' }).expect(200);
    await as.manager('delete', `/items/${id}`).expect(409);
    expect((await as.manager('post', `/items/${id}/archive`).expect(409)).body.code).toBe('con_existencias');
    await post(id, { kind: 'salida', quantity: '5' }).expect(201);
    await as.manager('post', `/items/${id}/archive`).expect(200);
    await post(id, {}).expect(422);
    await as.manager('post', `/items/${id}/restore`).expect(200);
    await enter(id, '1');
  });

  it('solo propietario y gestión llevan el almacén; los demás lo consultan', async () => {
    const id = await newItem();
    for (const role of ['worker', 'sales', 'viewer'] as const) {
      await as[role]('post', '/items').send(forms.item).expect(403);
      await as[role]('post', '/movements')
        .send({ ...forms.movement, itemId: id })
        .expect(403);
      await as[role]('get', '/movements').expect(200);
      await as[role]('get', '/lots').expect(200);
    }
  });
});

describe('movimientos', () => {
  it('entradas, salidas y ajustes cuadran con el saldo', async () => {
    const id = await newItem();
    await enter(id, '10,125');
    await post(id, { kind: 'salida', quantity: '0,1' }).expect(201);
    expect(await left(id)).toBe(10.025);
    const short = await post(id, { kind: 'salida', quantity: '10,026' }).expect(422);
    expect(short.body.fields.quantity).toBe('Solo quedan 10,025 kg');
    await post(id, { kind: 'ajuste', quantity: '8' }).expect(422);
    const fix = await post(id, { kind: 'ajuste', quantity: '8', reason: 'Recuento' }).expect(201);
    expect(fix.body.delta).toBe(-2.025);
    await post(id, { kind: 'ajuste', quantity: '8', reason: 'Recuento' }).expect(422);
    await post(id, { kind: 'ajuste', quantity: '0', reason: 'Se ha mojado' }).expect(201);
    expect(await left(id)).toBe(0);
    await balanced(id);
  });

  it('anular deja las existencias como estaban, una sola vez', async () => {
    const id = await newItem();
    await enter(id, '10');
    for (const more of [
      { kind: 'entrada', quantity: '3,333' },
      { kind: 'salida', quantity: '0,7' },
      { kind: 'ajuste', quantity: '4', reason: 'Recuento' },
    ]) {
      const { body } = await post(id, more).expect(201);
      const all = await Promise.all([reverse(body.id), reverse(body.id), reverse(body.id)]);
      expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      expect(await left(id)).toBe(10);
      const undo = all.find((r) => r.status === 200)!.body as MovementView;
      expect([undo.delta, undo.reversal]).toEqual([-body.delta, true]);
      await reverse(undo.id).expect(409);
    }
    const page = (await as.manager('get', `/movements?itemId=${id}`)).body as Page<MovementView>;
    expect([page.total, page.items.filter((m) => m.reversed).length]).toEqual([7, 3]);
    await balanced(id);
  });

  it('no anula una entrada que ya se ha gastado', async () => {
    const id = await newItem();
    const entry = await enter(id, '10');
    await post(id, { kind: 'salida', quantity: '4' }).expect(201);
    expect((await reverse(entry.id).expect(409)).body.code).toBe('sin_existencias');
    expect(await left(id)).toBe(6);
  });
});

describe('a la vez', () => {
  it('veinte salidas simultáneas nunca dejan saldo negativo', async () => {
    const id = await newItem();
    await enter(id, '1');
    const all = await Promise.all(
      Array.from({ length: 20 }, () => post(id, { kind: 'salida', quantity: '0,1' })),
    );
    expect(all.filter((r) => r.status === 201)).toHaveLength(10);
    expect(all.filter((r) => r.status === 422)).toHaveLength(10);
    expect(await left(id)).toBe(0);
    await balanced(id);
  }, 30_000);

  it('dos personas no pueden llevarse el mismo lote', async () => {
    const id = await newItem({ trackLots: true });
    for (const lotCode of ['A', 'B']) await enter(id, '5', { lotCode });
    const lotId = (await read(id)).lots.find((l) => l.code === 'A')!.id;
    const take = () => post(id, { kind: 'salida', quantity: '4', lotId });
    expect((await Promise.all([take(), take()])).map((r) => r.status).sort()).toEqual([201, 422]);
    expect(await left(id)).toBe(6);
    await balanced(id);
  });

  it('labores con los mismos productos en distinto orden no se bloquean entre sí', async () => {
    const [a, b] = [await newItem(), await newItem()];
    for (const id of [a, b]) await enter(id, '5');
    const line = (itemId: string) => ({ itemId, lotId: '', quantity: '1' });
    const all = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        as
          .worker('post', '/activities')
          .send({ ...forms.activity, inputs: (i % 2 ? [a, b] : [b, a]).map(line) }),
      ),
    );
    expect(all.map((r) => r.status).sort()).toEqual([...Array(5).fill(201), ...Array(5).fill(422)]);
    for (const id of [a, b]) {
      expect(await left(id)).toBe(0);
      await balanced(id);
    }
  }, 30_000);

  it('entradas simultáneas con el mismo código comparten lote', async () => {
    const id = await newItem({ trackLots: true });
    await Promise.all(Array.from({ length: 6 }, () => enter(id, '1,5', { lotCode: 'ÚNICO' })));
    expect((await read(id)).lots.map((l) => [l.code, l.quantity])).toEqual([['ÚNICO', 9]]);
    await balanced(id);
  });

  it('una cosecha no entra dos veces', async () => {
    const itemId = await newItem();
    const harvest = { ...forms.activity, kind: 'cosecha', quantity: '5', unit: 'kg' };
    const id = await create('activities', harvest);
    const store = () =>
      as
        .manager('put', `/activities/${id}`)
        .send({ ...harvest, entry: { itemId, quantity: '5', lotCode: '', expiresAt: '' } });
    const all = await Promise.all([store(), store(), store()]);
    expect(all.map((r) => r.status).sort()).toEqual([200, 422, 422]);
    expect(await left(itemId)).toBe(5);
  });

  it('corregir y borrar una labor a la vez no descuadra el almacén', async () => {
    const itemId = await newItem();
    await enter(itemId, '10');
    const body = (quantity: string) => ({ ...forms.activity, inputs: [{ itemId, lotId: '', quantity }] });
    const id = await create('activities', body('2'));
    await Promise.all([
      as.manager('put', `/activities/${id}`).send(body('5')),
      as.manager('put', `/activities/${id}`).send(body('7')),
      as.manager('delete', `/activities/${id}`),
    ]);
    expect(await left(itemId)).toBe(10);
    await balanced(itemId);
  });
});

describe('lotes', () => {
  it('piden código, guardan su caducidad y muestran su recorrido', async () => {
    const id = await newItem({ trackLots: true });
    expect((await post(id, {}).expect(422)).body.fields.lotCode).toBeTruthy();
    await enter(id, '5', { lotCode: 'L-1', expiresAt: '2027-01-31' });
    const other = await post(id, { lotCode: 'L-1', expiresAt: '2028-01-31' }).expect(422);
    expect(other.body.fields.expiresAt).toBeTruthy();
    await enter(id, '2', { lotCode: 'l-1' });
    expect((await post(id, { kind: 'salida', quantity: '1' }).expect(422)).body.fields.lotId).toBeTruthy();
    const [lot] = (await read(id)).lots;
    await post(id, { kind: 'salida', quantity: '7', lotId: lot!.id }).expect(201);

    const list = async (state: string) =>
      ((await as.viewer('get', `/lots?itemId=${id}&state=${state}`)).body as Page<LotView>).items;
    expect(await list('stock')).toEqual([]);
    expect((await list('all')).map((l) => [l.code, l.entered, l.quantity, l.expiresAt])).toEqual([
      ['L-1', 7, 0, '2027-01-31'],
    ]);
    const path = (await as.viewer('get', `/movements?lotId=${lot!.id}`)).body as Page<MovementView>;
    expect(path.items.map((m) => m.delta).sort()).toEqual([-7, 2, 5]);

    await enter(id, '1', { lotCode: 'L-2' });
    const rename = (code: string) =>
      as.manager('patch', `/lots/${lot!.id}`).send({ code, expiresAt: '', notes: 'Saco roto' });
    expect((await rename('L-2').expect(409)).body.fields.code).toBeTruthy();
    expect((await rename('L-3').expect(200)).body.notes).toBe('Saco roto');
  });
});

describe('de la cosecha al almacén', () => {
  it('entra al anotarla, por partes, sin pasar de lo cosechado', async () => {
    const itemId = await newItem({ trackLots: true, category: 'cosecha' });
    const harvest = { ...forms.activity, kind: 'cosecha', quantity: '10', unit: 'KG' };
    const entry = { itemId, quantity: '6', lotCode: 'C-1', expiresAt: '' };
    const { body } = await as
      .worker('post', '/activities')
      .send({ ...harvest, entry })
      .expect(201);
    expect(body.stored).toBe(6);
    const put = (more: object) => as.worker('put', `/activities/${body.id}`).send({ ...harvest, ...more });
    const over = await put({ entry: { ...entry, quantity: '4,001' } }).expect(422);
    expect(over.body.fields['entry.quantity']).toContain('quedan 4 kg');
    expect((await put({ entry: { ...entry, quantity: '4', lotCode: 'C-2' } }).expect(200)).body.stored).toBe(
      10,
    );

    const lots = ((await as.viewer('get', `/lots?itemId=${itemId}`)).body as Page<LotView>).items;
    expect(lots.map((l) => l.origins.map((o) => o.plotName))).toEqual([['Base'], ['Base']]);

    // Con el producto dentro no se puede quedar en menos, cambiar de unidad ni borrar.
    await put({ quantity: '9' }).expect(422);
    await put({ unit: 'cajas' }).expect(409);
    await put({ kind: 'labor' }).expect(409);
    await put({ quantity: '12', notes: 'Otra nota' }).expect(200);
    await as.manager('delete', `/activities/${body.id}`).expect(409);

    const moves = (await as.manager('get', `/movements?itemId=${itemId}`)).body as Page<MovementView>;
    for (const m of moves.items) await reverse(m.id).expect(200);
    expect(await left(itemId)).toBe(0);
    await as.manager('delete', `/activities/${body.id}`).expect(204);
    await balanced(itemId);
  });

  it('rechaza un artículo que se cuenta en otra unidad y no deja la cosecha a medias', async () => {
    const itemId = await newItem({ unit: 't' });
    const notes = `Siega ${unique()}`;
    const entry = { itemId, quantity: '1', lotCode: '', expiresAt: '' };
    const res = await as
      .worker('post', '/activities')
      .send({ ...forms.activity, kind: 'cosecha', quantity: '10', unit: 'kg', notes, entry })
      .expect(422);
    expect(res.body.fields['entry.itemId']).toBeTruthy();
    expect(await db.activity.count({ where: { notes } })).toBe(0);
  });
});

describe('cifras del almacén', () => {
  it('suma por meses lo que entra y sale, sin lo anulado, y restando lo devuelto', async () => {
    const itemId = await newItem();
    await enter(itemId, '10', { date: '2026-01-15' });
    await enter(itemId, '2,5', { date: '2026-01-20' });
    await post(itemId, { kind: 'salida', quantity: '1', date: '2026-02-03' }).expect(201);
    const wrong = await post(itemId, { kind: 'salida', quantity: '4', date: '2026-02-03' }).expect(201);
    await reverse(wrong.body.id).expect(200);
    await as
      .worker('post', '/activities')
      .send({ ...forms.activity, date: '2026-02-10', inputs: [{ itemId, lotId: '', quantity: '3' }] })
      .expect(201);
    const figures = async (more = '') =>
      (
        await as
          .viewer('get', `/movements/figures?from=2026-01-01&to=2026-02-28&itemId=${itemId}${more}`)
          .expect(200)
      ).body as StockFigure[];
    expect((await figures()).map((f) => [f.month, f.flow, f.quantity, f.count, f.plot])).toEqual([
      ['2026-01', 'in', 12.5, 2, null],
      ['2026-02', 'other', 1, 1, null],
      ['2026-02', 'work', 3, 1, 'Base'],
    ]);
    const dated = await as.viewer('get', `/movements?itemId=${itemId}&from=2026-02-01&to=2026-02-05`);
    expect(dated.body.items.every((m: MovementView) => m.date === '2026-02-03')).toBe(true);
    await as.viewer('get', '/movements/figures').expect(422);
  });

  it('una cosecha dice cuánto entró, sus lotes y a dónde fue lo demás', async () => {
    const itemId = await newItem({ trackLots: true, category: 'cosecha' });
    const { body } = await as
      .worker('post', '/activities')
      .send({
        ...forms.activity,
        kind: 'cosecha',
        date: '2019-06-01',
        quantity: '10',
        unit: 'kg',
        quality: 'Extra',
        destination: 'Cooperativa',
        entry: { itemId, quantity: '6', lotCode: 'D-1', expiresAt: '' },
      })
      .expect(201);
    expect((await as.viewer('get', `/activities/${body.id}`).expect(200)).body.stored).toBe(6);
    const [total] = (await as.viewer('get', '/activities/harvests?from=2019-06-01&to=2019-06-01')).body;
    expect([total.stored, total.destinations, total.qualities]).toEqual([
      6,
      [{ name: 'Cooperativa', quantity: 4 }],
      [{ name: 'Extra', quantity: 10 }],
    ]);
    const lots = (await as.viewer('get', `/lots?activityId=${body.id}`)).body as Page<LotView>;
    expect(lots.items.map((l) => l.code)).toEqual(['D-1']);
    await as.viewer('get', '/activities/00000000-0000-4000-8000-000000000000').expect(404);
  });
});

describe('insumos de una labor', () => {
  it('descuentan al anotarla y se compensan al corregirla o borrarla', async () => {
    const [a, b] = [await newItem(), await newItem({ trackLots: true })];
    await enter(a, '10');
    await enter(b, '10', { lotCode: 'X' });
    const lotId = (await read(b)).lots[0]!.id;
    const body = { ...forms.activity, kind: 'insumo', notes: '' };
    const line = (itemId: string, quantity: string, lot = '') => ({ itemId, lotId: lot, quantity });
    const stock = async () => [await left(a), await left(b)];

    const saved = await as
      .worker('post', '/activities')
      .send({ ...body, inputs: [line(a, '2,5'), line(b, '1', lotId)] })
      .expect(201);
    expect(await stock()).toEqual([7.5, 9]);
    expect(saved.body.inputs.map((l: { quantity: number }) => l.quantity).sort()).toEqual([1, 2.5]);
    const put = (inputs: object[], more = {}) =>
      as.worker('put', `/activities/${saved.body.id}`).send({ ...body, ...more, inputs });

    // Guardar sin tocar los insumos no crea movimientos nuevos.
    const count = () => db.stockMovement.count({ where: { itemId: { in: [a, b] } } });
    const before = await count();
    await put([line(a, '2,5'), line(b, '1', lotId)], { date: '2026-01-10', notes: 'Con nota' }).expect(200);
    expect(await count()).toBe(before);

    // Cuenta lo que ya tenía la labor: con 7,5 libres y 2,5 suyos puede llegar a 10.
    const over = await put([line(a, '10,5'), line(b, '1', lotId)]).expect(422);
    expect(over.body.fields['inputs.0.quantity']).toBe('Solo quedan 10 kg');
    expect(await stock()).toEqual([7.5, 9]);
    await put([line(a, '10')]).expect(200);
    expect(await stock()).toEqual([0, 10]);

    // Desde el almacén no se puede anular: la labor diría una cosa y las existencias otra.
    const used = await db.stockMovement.findFirstOrThrow({
      where: { sourceActivityId: saved.body.id, reversesId: null, reversedBy: { is: null } },
    });
    await reverse(used.id).expect(409);

    await put([line(a, '1'), line(a, '2')]).expect(422);
    await put([line(b, '1')]).expect(422);
    await as.worker('delete', `/activities/${saved.body.id}`).expect(204);
    expect(await stock()).toEqual([10, 10]);
    await balanced(a);
    await balanced(b);
  });

  it('si no hay bastante, ni se guarda la labor ni se termina la tarea', async () => {
    const [a, b] = [await newItem(), await newItem()];
    await enter(a, '5');
    const taskId = await create('tasks', forms.task);
    const inputs = [a, b].map((itemId) => ({ itemId, lotId: '', quantity: '1' }));
    const res = await as
      .worker('post', '/activities')
      .send({ ...forms.activity, taskId, inputs })
      .expect(422);
    expect(res.body.fields['inputs.1.quantity']).toBe('Solo quedan 0 kg');
    expect(await left(a)).toBe(5);
    expect((await db.task.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('pending');
  });
});
