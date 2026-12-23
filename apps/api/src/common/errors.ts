import {
  type ArgumentsHost,
  Catch,
  ConflictException,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@mowapp/shared';
import type { Response } from 'express';

const CODES: Record<number, string> = {
  400: 'peticion_invalida',
  401: 'sin_sesion',
  403: 'sin_permiso',
  404: 'no_encontrado',
  409: 'conflicto',
  422: 'datos_invalidos',
  429: 'demasiados_intentos',
  503: 'no_disponible',
};
const MESSAGES: Record<number, string> = { 404: 'No hemos encontrado lo que buscas' };

/** Todas las respuestas de error tienen la misma forma y nunca filtran detalles internos. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('API');

  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const body = error.getResponse();
      if (typeof body === 'object' && 'code' in body) return void res.status(status).json(body);
      const payload: ApiError = {
        code: CODES[status] ?? 'error',
        message: MESSAGES[status] ?? error.message,
      };
      return void res.status(status).json(payload);
    }
    this.log.error(error instanceof Error ? error.stack : error);
    res
      .status(500)
      .json({ code: 'error_interno', message: 'Algo ha fallado. Inténtalo de nuevo.' } satisfies ApiError);
  }
}

/** Para `.catch()`: convierte el choque de correo único en un error que entiende el formulario. */
export function emailTaken(error: unknown): never {
  if ((error as { code?: string } | null)?.code !== 'P2002') throw error;
  const message = 'Ese correo ya tiene cuenta';
  throw new ConflictException({ code: 'correo_en_uso', message, fields: { email: message } });
}
