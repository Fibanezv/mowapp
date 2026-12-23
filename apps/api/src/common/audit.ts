import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { tap } from 'rxjs';
import { isProduction } from '../env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { type AppRequest, type Identity, isWrite } from './access.js';
import { PrismaService } from './prisma.service.js';

/** Guarda el cambio y su registro en la misma transacción: o quedan los dos, o ninguno. */
@Injectable()
export class Audit {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async run<T>(
    who: Identity,
    action: string,
    resourceId: string | null,
    change: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const result = await this.db.$transaction(async (tx) => {
      const value = await change(tx);
      const created = (value as { id?: unknown } | null)?.id;
      await tx.auditEvent.create({
        data: {
          organizationId: who.organizationId,
          userId: who.userId,
          action,
          resourceId: resourceId ?? (typeof created === 'string' ? created : null),
        },
      });
      return value;
    });
    who.audited = true;
    return result;
  }
}

/** Avisa si alguna ruta que modifica datos se olvida de registrarlo. Fuera de producción, falla. */
@Injectable()
export class AuditCheck implements NestInterceptor {
  private readonly log = new Logger('Auditoría');

  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<AppRequest>();
    return next.handle().pipe(
      tap(() => {
        if (!isWrite(req) || !req.who || req.who.audited) return;
        const message = `Cambio sin registrar: ${req.method} ${req.path}`;
        this.log.error(message);
        if (!isProduction()) throw new InternalServerErrorException(message);
      }),
    );
  }
}
