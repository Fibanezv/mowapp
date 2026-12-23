import { Injectable, type PipeTransform, UnprocessableEntityException } from '@nestjs/common';
import type { ZodType } from 'zod';

@Injectable()
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const fields = Object.fromEntries(result.error.issues.map((i) => [i.path.join('.') || '_', i.message]));
    throw new UnprocessableEntityException({
      code: 'datos_invalidos',
      message: 'Revisa los datos enviados',
      fields,
    });
  }
}
