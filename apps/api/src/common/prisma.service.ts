import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { databaseUrl } from '../env.js';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';

const adapter = () => {
  const url = new URL(databaseUrl());
  return new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: 5,
    // MySQL 8 pide la clave pública al autenticar sin TLS; solo se permite en local.
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost'].includes(url.hostname),
  });
};

export const createPrisma = () => new PrismaClient({ adapter: adapter() });

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: adapter() });
  }

  /**
   * Transacción para guardar. Lee siempre lo último confirmado, también después de esperar un
   * bloqueo, y si MySQL la cancela por chocar con otra, la repite: `change` solo debe usar `tx`.
   */
  async write<T>(change: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++)
      try {
        return await this.$transaction(change, { isolationLevel: 'ReadCommitted', maxWait: 10_000 });
      } catch (error) {
        if ((error as { code?: string } | null)?.code !== 'P2034' || attempt === 4) throw error;
        await new Promise((done) => setTimeout(done, attempt * 20 * (1 + Math.random())));
      }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
