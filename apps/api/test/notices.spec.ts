import type { INestApplication } from '@nestjs/common';
import type { NoticeView } from '@mowapp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, start, tenant } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let org: Awaited<ReturnType<typeof tenant>>;
let owner: Awaited<ReturnType<typeof login>>;
let worker: Awaited<ReturnType<typeof login>>;
let viewer: Awaited<ReturnType<typeof login>>;
type Person = typeof owner;

const list = async (who: Person) => (await who.call('get', '/notices').expect(200)).body as NoticeView[];
const kinds = (notices: NoticeView[]) => notices.map((n) => n.kind);

beforeAll(async () => {
  ({ app, db } = await start());
  org = await tenant(db, ['owner', 'worker', 'viewer']);
  [owner, worker, viewer] = (await Promise.all(org.people.map((p) => login(app, p.email)))) as [
    Person,
    Person,
    Person,
  ];
});
afterAll(async () => {
  await org.remove();
  await app.close();
});

describe('avisos', () => {
  it('da la bienvenida con los pasos de cada puesto', async () => {
    const [mine, theirs, read] = await Promise.all([list(owner), list(worker), list(viewer)]);
    const steps = (n: NoticeView[]) => n.find((x) => x.kind === 'welcome')!.steps;
    expect(steps(mine).map((s) => s.done)).toEqual([false, false, false, false, false, true, false]);
    expect(steps(theirs).map((s) => s.title)).toEqual(['Anota tu primera labor']);
    expect(steps(read)).toEqual([]);
    expect(mine.every((n) => n.source === 'system' && !n.read)).toBe(true);
  });

  it('avisa de lo que pide atención, a quien puede verlo, hasta que se resuelve', async () => {
    const organizationId = org.id;
    const task = await db.task.create({
      data: { organizationId, title: 'Podar', dueAt: new Date('2026-01-10') },
    });
    const item = await db.inventoryItem.create({
      data: { organizationId, name: 'Abono', unit: 'kg', quantity: '2', minQuantity: '5' },
    });
    await db.lot.create({
      data: {
        organizationId,
        itemId: item.id,
        code: 'L1',
        quantity: '2',
        expiresAt: new Date('2026-01-10'),
      },
    });
    expect(kinds(await list(owner))).toEqual(expect.arrayContaining(['task', 'stock', 'expiry']));
    // La tarea no es suya y no lleva el almacén.
    expect((await list(worker)).filter((n) => n.source === 'daily')).toEqual([]);
    await db.task.update({ where: { id: task.id }, data: { assigneeId: org.people[1]!.userId } });
    expect(kinds(await list(worker))).toContain('task');
    await db.task.update({ where: { id: task.id }, data: { status: 'done' } });
    expect(kinds(await list(owner))).not.toContain('task');
  });

  it('cada persona marca los suyos, y no se guardan los que no existen', async () => {
    const id = 'system:welcome';
    const mark = (ids: string[], read: boolean) => owner.call('post', '/notices/read').send({ ids, read });
    const welcome = async (who: Person) => (await list(who)).find((n) => n.id === id)!.read;
    await mark([id, 'task:de-otra-empresa'], true).expect(204);
    await mark([id], true).expect(204);
    expect([await welcome(owner), await welcome(worker)]).toEqual([true, false]);
    expect(await db.noticeRead.count({ where: { organizationId: org.id } })).toBe(1);
    await mark([id], false).expect(204);
    expect(await welcome(owner)).toBe(false);
    await mark([], true).expect(422);
  });
});
