import { EXPENSE_CATEGORY_LABELS, type GeneralCost } from '@mowapp/shared';

/** Nombre de cada coste que no es de ninguna parcela. */
export const generalName = (kind: GeneralCost) =>
  kind === 'compras'
    ? 'Portes y otros conceptos de las compras'
    : kind === 'almacen'
      ? 'Salidas y mermas del almacén'
      : EXPENSE_CATEGORY_LABELS[kind];
