import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/common/prisma.service.js';
import { login, start } from './helpers.js';

let app: INestApplication;
let db: PrismaService;
let me: Awaited<ReturnType<typeof login>>;
const read = (path: string) => me.call('get', path);

beforeAll(async () => {
  ({ app, db } = await start());
  // Datos de ejemplo del comando de preparación.
  me = await login(app, 'propietaria@ejemplo.test', 'finca-de-ejemplo');
});
afterAll(async () => {
  await me.call('post', '/auth/logout');
  await app.close();
});

describe('API base', () => {
  it('responde al control de salud', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200, { status: 'ok' });
  });

  it('usa el mismo formato en todos los errores', async () => {
    const missing = await read('/nada').expect(404);
    expect(missing.body.code).toBe('no_encontrado');
    const invalid = await read('/activities?page=0&kind=otro').expect(422);
    expect(invalid.body.code).toBe('datos_invalidos');
    expect(Object.keys(invalid.body.fields).sort()).toEqual(['kind', 'page']);
  });

  it('pagina, filtra y ordena sin repetir filas', async () => {
    const [a, b] = await Promise.all(
      [1, 2].map((page) => read(`/activities?pageSize=5&page=${page}`).expect(200)),
    );
    const ids = [...a!.body.items, ...b!.body.items].map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(10);
    const water = await read('/activities?kind=riego&sort=date').expect(200);
    expect(water.body.items.every((x: { kind: string }) => x.kind === 'riego')).toBe(true);
    const dates = water.body.items.map((x: { date: string }) => x.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('el saldo de cada lote cuadra con sus ventas', async () => {
    const { body } = await read('/dashboard').expect(200);
    // Solo los de ejemplo: en la base local puede haber otros con salidas a mano.
    const lots = body.lots.filter((l: { lot: string }) => l.lot.startsWith('TR-26'));
    expect(lots.length).toBeGreaterThan(0);
    for (const lot of lots) {
      const sold = lot.sales.reduce((s: number, x: { quantity: number }) => s + x.quantity, 0);
      expect(lot.entered - sold).toBeCloseTo(lot.remaining, 3);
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
