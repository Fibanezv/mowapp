import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { isProduction } from '../env.js';
import { PrismaService } from './prisma.service.js';

type TenantRequest = Request & { organizationId?: string };

/**
 * PROVISIONAL (fase 0): fija la empresa de ejemplo mientras no existe la sesión.
 * La fase 1 lo sustituye por la sesión real. En producción rechaza todo a propósito.
 */
@Injectable()
export class DemoTenantGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    if (isProduction()) throw new ForbiddenException('Acceso no disponible');
    const org = await this.db.organization.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!org) throw new ServiceUnavailableException('Faltan los datos de ejemplo: ejecuta npm run db:seed');
    context.switchToHttp().getRequest<TenantRequest>().organizationId = org.id;
    return true;
  }
}

/** La empresa sale siempre del contexto validado, nunca de lo que envíe el navegador. */
export const OrgId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const id = context.switchToHttp().getRequest<TenantRequest>().organizationId;
  if (!id) throw new ForbiddenException();
  return id;
});
