import { createPrisma } from '../src/common/prisma.service.js';
import { databaseUrl, isProduction } from '../src/env.js';

/** Quita de la base local las personas que crean las pruebas de navegador. */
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
await db.$disconnect();
