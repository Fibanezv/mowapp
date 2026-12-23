/**
 * Cada familia de cultivo tiene un color y una textura propios en toda la aplicación.
 * El color nunca va solo: la textura y el nombre siempre lo acompañan.
 */
export const CROP_FAMILIES = ['trufa', 'cereal', 'lavanda', 'almendro', 'vina', 'otro'] as const;
export type CropFamily = (typeof CROP_FAMILIES)[number];

const MATCHERS: [CropFamily, RegExp][] = [
  ['trufa', /truf|encina|carrasca|roble|quejigo/],
  ['cereal', /trigo|cebada|avena|centeno|cereal|maiz|girasol/],
  ['lavanda', /lavand|espliego|tomillo|romero|aromatic/],
  ['almendro', /almendr|cerez|melocot|manzan|ciruel|peral|frutal/],
  ['vina', /vina|viñedo|uva|vid|garnacha|tempranillo/],
];

export function cropFamily(name: string | null | undefined): CropFamily {
  if (!name) return 'otro';
  const plain = name.toLocaleLowerCase('es').replace(/ñ/g, 'n').normalize('NFD').replace(/\p{M}/gu, '');
  return MATCHERS.find(([, pattern]) => pattern.test(plain))?.[0] ?? 'otro';
}
