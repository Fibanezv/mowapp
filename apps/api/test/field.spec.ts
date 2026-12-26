import type { INestApplication } from '@nestjs/common';
import { ROLES } from '@mowapp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, samples, start, tenant } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let org: Awaited<ReturnType<typeof tenant>>;
const as = {} as Record<(typeof ROLES)[number], Awaited<ReturnType<typeof login>>['call']>;
let plotId: string;
let cropId: string;
let forms: ReturnType<typeof samples>;

beforeAll(async () => {
  ({ app, db } = await start());
  org = await tenant(db, [...ROLES]);
  for (const p of org.people) as[p.role] = (await login(app, p.email)).call;
  plotId = await create('plots', { ...samples('', '').plot, name: 'Base' });
  cropId = await create('crops', { ...samples('', '').crop, name: 'Base' });
  forms = samples(plotId, cropId);
});
afterAll(async () => {
  await org.remove();
  await app.close();
});

const create = async (path: string, body: object): Promise<string> =>
  (await as.manager('post', `/${path}`).send(body).expect(201)).body.id;

describe('empresa', () => {
  it('se guarda con los datos opcionales vacíos, tal como los envía la web', async () => {
    const body = { name: 'Prueba', taxId: null, address: null, phone: null, areaUnit: 'ha' };
    await as.owner('patch', '/organization').send(body).expect(200);
  });
});

describe('parcelas', () => {
  const ring = [
    [-0.822, 40.152],
    [-0.82, 40.152],
    [-0.82, 40.15],
    [-0.822, 40.15],
  ];

  it('calcula la superficie del contorno, salvo que se escriba a mano', async () => {
    const drawn = await as
      .manager('post', '/plots')
      .send({ ...forms.plot, ring })
      .expect(201);
    expect(drawn.body.areaHa).toBeCloseTo(3.79, 1);
    expect(drawn.body.ring).toHaveLength(5);
    expect(drawn.body.center[0]).toBeCloseTo(-0.821, 4);
    const url = `/plots/${drawn.body.id}`;
    const typed = await as
      .manager('patch', url)
      .send({ ...forms.plot, ring, declaredAreaHa: '3,5' })
      .expect(200);
    expect(typed.body.areaHa).toBe(3.5);
    const cleared = await as.manager('patch', url).send(forms.plot).expect(200);
    expect([cleared.body.areaHa, cleared.body.ring, cleared.body.center]).toEqual([null, [], null]);
    await as.manager('delete', url).expect(204);
  });

  it('rechaza un contorno que se cruza', async () => {
    const [a, b, c, d] = ring;
    const res = await as.manager('post', '/plots').send({ ...forms.plot, ring: [a, c, b, d] });
    expect([res.status, res.body.fields.ring]).toEqual([422, 'Los lados del contorno se cruzan']);
  });

  it('con historial no se borra, pero se archiva y se recupera', async () => {
    const id = await create('plots', { ...forms.plot, name: 'Con historial' });
    await create('activities', { ...forms.activity, plotId: id });
    expect((await as.manager('delete', `/plots/${id}`).expect(409)).body.code).toBe('en_uso');
    await as.manager('post', `/plots/${id}/archive`).expect(200);
    const ids = async (path: string) =>
      (await as.viewer('get', path)).body.map((p: { id: string }) => p.id) as string[];
    expect(await ids('/plots')).not.toContain(id);
    expect(await ids('/plots?archived=true')).toContain(id);
    const board = await as.viewer('get', '/dashboard');
    expect(board.body.plots.some((p: { id: string }) => p.id === id)).toBe(false);
    await as
      .manager('post', '/tasks')
      .send({ ...forms.task, plotId: id })
      .expect(422);
    await as.manager('post', `/plots/${id}/restore`).expect(200);
    expect(await ids('/plots')).toContain(id);
  });
});

describe('filtros por finca', () => {
  it('labores, tareas y cosechas se piden por finca o sin finca', async () => {
    const farm = await create('farms', { ...forms.farm, name: 'La de los filtros' });
    const inside = await create('plots', { ...forms.plot, name: 'Dentro', farmId: farm });
    const outside = await create('plots', { ...forms.plot, name: 'Fuera', farmId: '' });
    const mine = [];
    for (const plotId of [inside, outside]) {
      mine.push(await create('activities', { ...forms.activity, plotId }));
      await create('tasks', { ...forms.task, plotId });
    }
    const read = async (path: string) => (await as.viewer('get', path).expect(200)).body;
    const activities = async (farmId: string) =>
      (await read(`/activities?pageSize=100&farmId=${farmId}`)).items.map((a: { id: string }) => a.id);
    expect(await activities(farm)).toEqual([mine[0]]);
    expect(await activities('none')).toContain(mine[1]);
    expect(await activities('none')).not.toContain(mine[0]);
    const tasks = (await read(`/tasks?farmId=${farm}`)).items;
    expect(tasks.map((t: { plotId: string; farmId: string }) => [t.plotId, t.farmId])).toEqual([
      [inside, farm],
    ]);
    // Una tarea de toda la empresa no es de ninguna finca.
    const general = await create('tasks', { ...forms.task, plotId: '' });
    const loose = (await read('/tasks?pageSize=500&farmId=none')).items;
    expect(loose.map((t: { id: string }) => t.id)).not.toContain(general);
    expect(await read(`/activities/harvests?farmId=${farm}`)).toEqual([]);
    await as.viewer('get', '/tasks?farmId=otra').expect(422);
    expect((await read('/dashboard')).farms).toContainEqual({
      id: farm,
      name: 'La de los filtros',
      design: null,
    });
  });
});

describe('cultivos y campañas', () => {
  it('guarda el diseño elegido y rechaza los que no existen', async () => {
    const { crop, plot } = samples('', '');
    const id = await create('crops', { ...crop, name: 'Con diseño', design: 'terrazas' });
    const read = async () =>
      ((await as.viewer('get', '/crops').expect(200)).body as { id: string; design: string | null }[]).find(
        (c) => c.id === id,
      )!;
    expect((await read()).design).toBe('terrazas');
    await as
      .manager('patch', `/crops/${id}`)
      .send({ ...crop, name: 'Con diseño' })
      .expect(200);
    expect((await read()).design).toBeNull();
    await as
      .manager('post', '/crops')
      .send({ ...crop, name: 'Otro', design: 'cajas' })
      .expect(422);
    await as
      .manager('post', '/plots')
      .send({ ...plot, name: 'Otra', design: 'naves' })
      .expect(422);
  });
  it('no repite nombres en el catálogo', async () => {
    await create('crops', { ...forms.crop, name: 'Olivo' });
    const res = await as
      .manager('post', '/crops')
      .send({ ...forms.crop, name: 'olivo' })
      .expect(409);
    expect(res.body.fields.name).toBeTruthy();
  });

  it('una siembra se termina y deja libre la parcela', async () => {
    const plot = await create('plots', { ...forms.plot, name: 'Rotación' });
    const id = await create('plantings', { ...forms.planting, plotId: plot });
    const crop = async () =>
      (await as.viewer('get', '/plots')).body.find((p: { id: string }) => p.id === plot).crop;
    expect(await crop()).toBe('Base');
    const body = { ...forms.planting, plotId: plot, status: 'finished' };
    await as.manager('patch', `/plantings/${id}`).send(body).expect(422);
    await as
      .manager('patch', `/plantings/${id}`)
      .send({ ...body, finishedAt: '2026-07-01' })
      .expect(200);
    expect(await crop()).toBeNull();
  });

  it('un cultivo permanente no se liga a ninguna campaña', async () => {
    const campaignId = await create('campaigns', { name: 'Permanente', startDate: '', endDate: '' });
    const crop = await create('crops', { ...forms.crop, name: 'Almendro', permanent: true });
    const res = await as.manager('post', '/plantings').send({ ...forms.planting, cropId: crop, campaignId });
    expect([res.status, res.body.campaignId]).toEqual([201, null]);
  });

  it('una campaña cerrada no admite cambios hasta que el propietario la reabre', async () => {
    const campaign = { name: 'Cerrada', startDate: '2025-09-01', endDate: '2026-08-31' };
    const campaignId = await create('campaigns', campaign);
    const planting = await create('plantings', { ...forms.planting, campaignId });
    const activity = await create('activities', { ...forms.activity, plantingId: planting });
    await as.manager('post', `/campaigns/${campaignId}/close`).expect(200);
    const blocked = [
      as.manager('patch', `/campaigns/${campaignId}`).send(campaign),
      as.manager('patch', `/plantings/${planting}`).send(forms.planting),
      as.manager('post', '/plantings').send({ ...forms.planting, campaignId }),
      as.manager('post', '/activities').send({ ...forms.activity, plantingId: planting }),
      as.manager('put', `/activities/${activity}`).send(forms.activity),
      as.manager('delete', `/activities/${activity}`),
    ];
    for (const req of blocked) expect((await req).body.code).toBe('campana_cerrada');
    await as.manager('post', `/campaigns/${campaignId}/reopen`).expect(403);
    await as.owner('post', `/campaigns/${campaignId}/reopen`).expect(200);
    await as.manager('put', `/activities/${activity}`).send(forms.activity).expect(200);
  });
});

describe('tareas', () => {
  const following = (id: string) => db.task.findMany({ where: { previousId: id } });

  it('al terminar una que se repite crea la siguiente, una sola vez', async () => {
    const id = await create('tasks', { ...forms.task, repeat: 'monthly' });
    const finish = () => as.worker('patch', `/tasks/${id}`).send({ status: 'done' });
    const all = await Promise.all([finish(), finish(), finish()]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    const next = await following(id);
    expect(next.map((t) => t.dueAt!.toISOString().slice(0, 10))).toEqual(['2026-02-28']);
    await as.worker('patch', `/tasks/${id}`).send({ status: 'pending' }).expect(200);
    expect(await following(id)).toEqual([]);
  });

  it('se reparte, se mueve de día y se filtra', async () => {
    const worker = org.people.find((p) => p.role === 'worker')!.userId;
    const id = await create('tasks', { ...forms.task, title: 'Mía', assigneeId: worker });
    const mine = await as.worker('get', '/tasks?mine=true').expect(200);
    expect(mine.body.items.map((t: { id: string }) => t.id)).toEqual([id]);
    await as.worker('patch', `/tasks/${id}/date`).send({ dueAt: '2026-03-01' }).expect(403);
    await as.manager('patch', `/tasks/${id}/date`).send({ dueAt: '2026-03-01' }).expect(200);
    const march = await as.viewer('get', '/tasks?from=2026-03-01&to=2026-03-31');
    expect(march.body.items.map((t: { title: string }) => t.title)).toEqual(['Mía']);
  });

  it('se termina a la vez que se registra su labor, una sola vez', async () => {
    const taskId = await create('tasks', forms.task);
    const save = () => as.worker('post', '/activities').send({ ...forms.activity, taskId });
    const all = await Promise.all([save(), save()]);
    expect(all.map((r) => r.status).sort()).toEqual([201, 409]);
    const task = await db.task.findUniqueOrThrow({ where: { id: taskId }, include: { activity: true } });
    expect([task.status, task.activity?.notes]).toEqual(['done', 'Poda']);
    await as.manager('delete', `/tasks/${taskId}`).expect(409);
  });

  it('si la labor no vale, la tarea sigue pendiente', async () => {
    const taskId = await create('tasks', forms.task);
    const plantingId = '00000000-0000-4000-8000-000000000000';
    await as
      .worker('post', '/activities')
      .send({ ...forms.activity, taskId, plantingId })
      .expect(422);
    expect((await db.task.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('pending');
  });
});

describe('labores y cosechas', () => {
  it('campo solo corrige las suyas; consulta y ventas, ninguna', async () => {
    const own = await as.worker('post', '/activities').send(forms.activity).expect(201);
    expect([own.body.minutes, own.body.editable]).toEqual([90, true]);
    await as
      .worker('put', `/activities/${own.body.id}`)
      .send({ ...forms.activity, hours: 2 })
      .expect(200);
    const theirs = await create('activities', forms.activity);
    await as.worker('put', `/activities/${theirs}`).send(forms.activity).expect(403);
    await as.worker('delete', `/activities/${theirs}`).expect(403);
    for (const role of ['sales', 'viewer'] as const)
      await as[role]('post', '/activities').send(forms.activity).expect(403);
    await as.manager('delete', `/activities/${own.body.id}`).expect(204);
  });

  it('suma las cosechas por cultivo sin mezclar unidades', async () => {
    const plantingId = await create('plantings', forms.planting);
    const harvest = { ...forms.activity, kind: 'cosecha', plantingId, date: '2026-05-05' };
    await as.worker('post', '/activities').send(harvest).expect(422);
    for (const [quantity, unit] of [
      ['10,5', 'kg'],
      ['4,5', 'kg'],
      ['2', 'cajas'],
    ])
      await create('activities', { ...harvest, quantity, unit, quality: 'Extra' });
    const res = await as.viewer('get', '/activities/harvests?from=2026-05-01&to=2026-05-31').expect(200);
    const totals = res.body.map((t: { quantity: number; unit: string }) => [t.quantity, t.unit]);
    expect(totals.sort()).toEqual([
      [15, 'kg'],
      [2, 'cajas'],
    ]);
  });
});
