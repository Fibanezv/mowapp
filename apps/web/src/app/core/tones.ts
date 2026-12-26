/**
 * Un color por concepto, el mismo en toda la aplicación. Los valores están en `styles.css`, en claro y en
 * oscuro. El texto nunca lleva estos colores: van en barras, cuadros de leyenda e iconos.
 */
export const TONE = {
  sales: 'var(--mark)',
  harvest: 'var(--harvest)',
  work: 'var(--work)',
  water: 'var(--water)',
  material: 'var(--material)',
  expense: 'var(--expense)',
  costs: 'var(--ink-2)',
} as const;

/** Para las partes de un total: fincas, clientes, productos… Siempre en este orden; lo demás, en gris. */
export const SERIES = [TONE.sales, TONE.harvest, TONE.work, TONE.material, TONE.water];
/** Lo pendiente, junto a lo cobrado. */
export const PALE = 'color-mix(in oklab, var(--mark) 28%, var(--surface))';
export const REST = 'color-mix(in oklab, var(--ink-2) 45%, var(--surface))';
