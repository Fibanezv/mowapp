import { HttpException, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { fingerprint } from './sessions.js';

const WINDOW = 15 * 60_000;

/**
 * Limita los intentos de adivinar una contraseña. Cuenta antes de comprobarla y de una
 * en una, para que muchas peticiones a la vez no se salten el límite.
 */
@Injectable()
export class Attempts {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async take(name: string, limit: number) {
    const key = fingerprint(name);
    const now = new Date();
    const since = new Date(now.getTime() - WINDOW);
    // Pasado el límite no se renueva la fecha: el bloqueo acaba a los 15 minutos aunque sigan probando.
    // La fila queda bloqueada hasta el final, así cada petición lee su propio número de intento.
    const row = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO login_attempts (\`key\`, failures, updated_at) VALUES (${key}, 1, ${now})
        ON DUPLICATE KEY UPDATE
          failures = IF(updated_at < ${since}, 1, failures + 1),
          updated_at = IF(failures <= ${limit}, ${now}, updated_at)`;
      return tx.loginAttempt.findUnique({ where: { key } });
    });
    if (row && row.failures > limit)
      throw new HttpException(
        { code: 'demasiados_intentos', message: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' },
        429,
      );
  }

  /** La contraseña era correcta: empieza de cero. */
  async clear(name: string) {
    await this.db.loginAttempt.deleteMany({ where: { key: fingerprint(name) } });
  }

  /** Devuelve el intento sin perdonar los fallos anteriores, que pueden ser de otras cuentas. */
  async giveBack(name: string) {
    await this.db.loginAttempt.updateMany({
      where: { key: fingerprint(name), failures: { gt: 0 } },
      data: { failures: { decrement: 1 } },
    });
  }
}
