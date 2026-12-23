import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { PrismaService } from '../src/common/prisma.service.js';

let app: INestApplication;
let db: PrismaService;
const api = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await createApp();
  await app.init();
  db = app.get(PrismaService);
});
afterAll(() => app.close());

describe('API base', () => {
  it('responde al control de salud', async () => {
    await api().get('/api/v1/health').expect(200, { status: 'ok' });
  });

  it('usa el mismo formato en todos los errores', async () => {
    const missing = await api().get('/api/v1/nada').expect(404);
    expect(missing.body.code).toBe('no_encontrado');
    const invalid = await api().get('/api/v1/activities?page=0&kind=otro').expect(422);
    expect(invalid.body.code).toBe('datos_invalidos');
    expect(Object.keys(invalid.body.fields).sort()).toEqual(['kind', 'page']);
  });

  it('pagina, filtra y ordena sin repetir filas', async () => {
    const [a, b] = await Promise.all(
      [1, 2].map((page) => api().get(`/api/v1/activities?pageSize=5&page=${page}`).expect(200)),
    );
    const ids = [...a!.body.items, ...b!.body.items].map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(10);
    const water = await api().get('/api/v1/activities?kind=riego&sort=date').expect(200);
    expect(water.body.items.every((x: { kind: string }) => x.kind === 'riego')).toBe(true);
    const dates = water.body.items.map((x: { date: string }) => x.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('no muestra ni modifica datos de otra empresa', async () => {
    const other = await db.organization.create({
      data: {
        name: 'Ajena',
        createdAt: new Date(Date.now() + 1000),
        tasks: { create: { title: 'Secreta' } },
      },
      include: { tasks: true },
    });
    try {
      const board = await api().get('/api/v1/dashboard').expect(200);
      expect(JSON.stringify(board.body)).not.toContain('Secreta');
      const id = other.tasks[0]!.id;
      await api().patch(`/api/v1/tasks/${id}`).send({ status: 'done' }).expect(404);
      expect((await db.task.findUniqueOrThrow({ where: { id } })).status).toBe('pending');
    } finally {
      await db.task.deleteMany({ where: { organizationId: other.id } });
      await db.organization.delete({ where: { id: other.id } });
    }
  });

  it('el saldo de cada lote cuadra con sus ventas', async () => {
    const { body } = await api().get('/api/v1/dashboard').expect(200);
    expect(body.lots.length).toBeGreaterThan(0);
    for (const lot of body.lots) {
      const sold = lot.sales.reduce((s: number, x: { quantity: number }) => s + x.quantity, 0);
      expect(lot.entered - sold).toBeCloseTo(lot.remaining, 3);
    }
  });

  it('cierra el acceso provisional en producción', async () => {
    process.env['NODE_ENV'] = 'production';
    try {
      await api().get('/api/v1/dashboard').expect(403);
    } finally {
      process.env['NODE_ENV'] = 'test';
    }
  });
});

describe('Prisma con MySQL (0.4)', () => {
  it('bloquea la fila: veinte salidas simultáneas nunca dejan saldo negativo', async () => {
    const org = await db.organization.create({
      data: { name: 'Concurrencia', createdAt: new Date(Date.now() + 1000) },
    });
    const item = await db.inventoryItem.create({
      data: { organizationId: org.id, name: 'Prueba', unit: 'kg', quantity: '1.000' },
    });
    try {
      const take = () =>
        db.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM inventory_items WHERE id = ${item.id} FOR UPDATE`;
            const row = await tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
            if (row.quantity.lessThan('0.1')) throw new Error('sin saldo');
            await tx.inventoryItem.update({
              where: { id: item.id },
              data: { quantity: row.quantity.minus('0.1') },
            });
          },
          { maxWait: 15_000, timeout: 15_000, isolationLevel: 'ReadCommitted' },
        );
      const results = await Promise.allSettled(Array.from({ length: 20 }, take));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
      const end = await db.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
      expect(end.quantity.toFixed(3)).toBe('0.000');
    } finally {
      await db.inventoryItem.delete({ where: { id: item.id } });
      await db.organization.delete({ where: { id: org.id } });
    }
  }, 30_000);
});
