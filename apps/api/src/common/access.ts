import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { can, type Permission, type Role } from '@mowapp/shared';
import type { Request } from 'express';
import { PrismaService } from './prisma.service.js';
import { fingerprint, readCookie, sessionInclude, type SessionRow } from './sessions.js';

export interface Identity {
  userId: string;
  organizationId: string;
  role: Role;
  session: SessionRow;
  /** Lo marca `Audit` al registrar el cambio. */
  audited?: boolean;
}
export type AppRequest = Request & { who?: Identity };

interface Rule {
  permission: Permission | 'public' | 'anyone';
  whilePending?: boolean;
}
const RULE = 'mowapp:access';

/** Sin sesión. */
export const Public = () => SetMetadata(RULE, { permission: 'public' } satisfies Rule);
/** Cualquier persona con sesión. `whilePending`: también con la contraseña temporal sin cambiar. */
export const Anyone = (options: { whilePending?: boolean } = {}) =>
  SetMetadata(RULE, { permission: 'anyone', ...options } satisfies Rule);
/** Solo los roles que tengan ese permiso. */
export const Allow = (permission: Permission) => SetMetadata(RULE, { permission } satisfies Rule);

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
export const isWrite = (req: Request) => !SAFE.has(req.method);

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Se aplica a todas las rutas. Una ruta sin regla queda cerrada: hay que decidir
 * expresamente quién puede usarla.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly db: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AppRequest>();
    const rule = this.reflector.getAllAndOverride<Rule | undefined>(RULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) throw new ForbiddenException('Ruta sin permisos definidos');
    if (isWrite(req) && req.headers['sec-fetch-site'] === 'cross-site')
      throw new ForbiddenException('Petición de otro sitio');
    if (rule.permission === 'public') return true;

    const who = await this.identify(req);
    if (isWrite(req) && !same(String(req.headers['x-csrf-token'] ?? ''), who.session.csrfToken))
      throw new ForbiddenException({
        code: 'csrf',
        message: 'La página ha caducado. Recárgala e inténtalo de nuevo.',
      });
    if (who.session.user.forcePasswordChange && !rule.whilePending)
      throw new ForbiddenException({
        code: 'cambio_pendiente',
        message: 'Cambia antes tu contraseña temporal',
      });
    if (rule.permission !== 'anyone' && !can(who.role, rule.permission))
      throw new ForbiddenException('No tienes permiso para hacer esto');
    req.who = who;
    return true;
  }

  private async identify(req: Request): Promise<Identity> {
    const token = readCookie(req);
    const session =
      token &&
      (await this.db.loginSession.findUnique({
        where: { tokenHash: fingerprint(token) },
        include: sessionInclude,
      }));
    if (!session || session.expiresAt < new Date()) throw new UnauthorizedException('Inicia sesión');
    const { userId, organizationId } = session;
    // Rol y baja se leen en cada petición, para que un cambio tenga efecto inmediato.
    const member = await this.db.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!member?.active) throw new UnauthorizedException('Tu acceso está desactivado');
    if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000)
      await this.db.loginSession.updateMany({
        where: { tokenHash: session.tokenHash },
        data: { lastSeenAt: new Date() },
      });
    return { userId, organizationId, role: member.role as Role, session };
  }
}

export const Who = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const who = context.switchToHttp().getRequest<AppRequest>().who;
  if (!who) throw new UnauthorizedException();
  return who;
});

/** La empresa sale siempre de la sesión, nunca de lo que envíe el navegador. */
export const OrgId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const who = context.switchToHttp().getRequest<AppRequest>().who;
  if (!who) throw new UnauthorizedException();
  return who.organizationId;
});
