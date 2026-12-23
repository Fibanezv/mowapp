import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ApiErrorFilter } from './common/errors.js';
import { isProduction } from './env.js';

export const describeApi = (app: INestApplication) =>
  SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Mowapp API').setVersion('1').build());

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: process.env['NODE_ENV'] === 'test' ? false : ['error', 'warn', 'log'],
  });
  // La dirección real llega del proxy, que siempre está en este mismo equipo.
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiErrorFilter());
  app.enableShutdownHooks();
  if (!isProduction()) SwaggerModule.setup('api/docs', app, () => describeApi(app));
  return app;
}
