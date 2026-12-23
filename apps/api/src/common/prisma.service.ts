import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { databaseUrl } from '../env.js';
import { PrismaClient } from '../generated/prisma/client.js';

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
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
