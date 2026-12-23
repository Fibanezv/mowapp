/**
 * Cada familia de cultivo se dibuja de una forma en los planos. «Almendro» es la de los
 * árboles en filas, como olivos y frutales. El nombre del cultivo acompaña siempre al dibujo.
 */
export const CROP_FAMILIES = ['trufa', 'cereal', 'lavanda', 'almendro', 'vina', 'otro'] as const;
export type CropFamily = (typeof CROP_FAMILIES)[number];

const MATCHERS: [CropFamily, RegExp][] = [
  ['trufa', /truf|encina|carrasca|roble|quejigo/],
  ['cereal', /trigo|cebada|avena|centeno|cereal|maiz|girasol/],
  ['lavanda', /lavand|espliego|tomillo|romero|aromatic/],
  [
    'almendro',
    /almendr|oliv|cerez|melocot|albaricoq|manzan|ciruel|peral|naranj|limon|mandarin|pistach|nogal|avellan|higuer|granado|aguacate|castan|frutal/,
  ],
  ['vina', /vina|viñedo|uva|vid|garnacha|tempranillo/],
];

export function cropFamily(name: string | null | undefined): CropFamily {
  if (!name) return 'otro';
  const plain = name.toLocaleLowerCase('es').replace(/ñ/g, 'n').normalize('NFD').replace(/\p{M}/gu, '');
  return MATCHERS.find(([, pattern]) => pattern.test(plain))?.[0] ?? 'otro';
}
