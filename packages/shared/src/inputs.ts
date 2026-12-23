import { z } from 'zod';

/* Piezas de formulario. Aceptan también su propio resultado, porque la web valida antes de enviar y la API repite la validación. */

export const nameInput = z.string().trim().min(2, 'Escribe al menos 2 letras').max(120, 'Es demasiado largo');

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'Es demasiado largo')
    .nullable()
    .transform((v) => v || null);

export const optionalId = z
  .union([z.uuid(), z.literal(''), z.null()], 'Elige una opción de la lista')
  .transform((v) => v || null);
export const requiredId = z.uuid('Elige una opción de la lista');

export const optionalDate = z
  .union([z.iso.date(), z.literal(''), z.null()], 'Escribe una fecha válida')
  .transform((v) => v || null);

/** Fecha de algo que ya ha pasado. */
export const pastDate = z.iso
  .date('Escribe una fecha válida')
  // Un día de margen, por la diferencia horaria entre el servidor y quien escribe.
  .refine((d) => Date.parse(d) <= Date.now() + 86_400_000, 'No puede ser una fecha futura');

export const optionalEmail = z
  .union(
    [
      z.literal(''),
      z.null(),
      z.string().trim().toLowerCase().max(254).pipe(z.email('Escribe un correo válido')),
    ],
    {
      error: 'Escribe un correo válido',
    },
  )
  .transform((v) => v || null);

/** La crea el formulario al abrirse: reintentar con la misma no repite la operación. */
export const operationKey = z.uuid('Vuelve a abrir el formulario');

const THOUSANDS = /^\d{1,3}(\.\d{3})+$/;

/** Número escrito a mano, con coma decimal. «1.500» se rechaza: podría ser mil quinientos o uno y medio. */
export const optionalNumber = (max: number, { decimals = 2, min = 0 } = {}) =>
  z.union([z.string(), z.number(), z.null()]).transform((value, ctx): number | null => {
    const fail = (message: string) => {
      ctx.addIssue({ code: 'custom', message });
      return z.NEVER;
    };
    if (value === null) return null;
    let n: number;
    if (typeof value === 'number') n = value;
    else {
      const text = value.trim();
      if (!text) return null;
      if (THOUSANDS.test(text)) return fail('Escribe los miles sin punto y los decimales con coma');
      n = Number(text.includes(',') ? text.replaceAll('.', '').replace(',', '.') : text);
    }
    if (!Number.isFinite(n)) return fail('Escribe un número');
    if (n < min) return fail(min > 0 ? `Tiene que ser ${min} o más` : 'No puede ser negativo');
    if (n > max) return fail('Es un número demasiado grande');
    if (decimals === 0 && !Number.isInteger(n)) return fail('Escribe un número entero');
    return +n.toFixed(decimals);
  });

/** Euros por unidad, con decimales de céntimo. */
export const unitPriceInput = optionalNumber(1_000_000, { decimals: 4 });
export const requiredPrice = unitPriceInput.transform((n, ctx): number => {
  if (n !== null) return n;
  ctx.addIssue({ code: 'custom', message: 'Escribe el precio' });
  return z.NEVER;
});

/** Importe en euros, mayor que cero. */
export const requiredAmount = (max: number) =>
  optionalNumber(max).transform((n, ctx): number => {
    if (n) return n;
    ctx.addIssue({ code: 'custom', message: 'Escribe el importe' });
    return z.NEVER;
  });
