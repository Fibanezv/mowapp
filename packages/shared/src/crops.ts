/**
 * Cada familia de cultivo se dibuja de una forma en los planos. El nombre del cultivo acompaña
 * siempre al dibujo. «Otro» es el dibujo neutro para lo que no se reconoce.
 */
export const CROP_FAMILIES = [
  'encinar',
  'olivar',
  'almendro',
  'frutales',
  'vina',
  'lavanda',
  'cereal',
  'maiz',
  'girasol',
  'patata',
  'huerta',
  'invernadero',
  'pradera',
  'barbecho',
  'monte',
  'otro',
] as const;
export type CropFamily = (typeof CROP_FAMILIES)[number];

/** Se prueban en orden: «tomate de invernadero» es invernadero y «maíz forrajero», maíz. */
const MATCHERS: [CropFamily, RegExp][] = [
  ['invernadero', /invernader|\btunel|vivero|semillero/],
  ['encinar', /truf|encina|carrasca|roble|quejigo/],
  ['olivar', /oliv|aceitun|arbequin|picual|hojiblanc|empeltre/],
  ['almendro', /almendr|pistach|nogal|nuez|avellan|castan|algarrob|higuer|\bhigos?\b/],
  [
    'frutales',
    /frutal|manzan|\bpera(l|s|les)?\b|cerez|guind|melocot|nectarin|albaricoq|ciruel|paraguay|naranj|limon|mandarin|clementin|pomel|citric|granad[oa]|aguacat|mango|kiwi|caqui|membrill|nispero|platan|arandan|frambues|zarzamor|\bmoras?\b/,
  ],
  ['maiz', /maiz|sorgo|cana de azucar/],
  ['girasol', /girasol/],
  ['patata', /patata|\bpapas?\b|remolach|boniato|batata|cacahuet/],
  [
    'cereal',
    /trigo|cebada|avena|centeno|triticale|espelta|escanda|cereal|arroz|colza|quinoa|\bmijo\b|camelina/,
  ],
  ['lavanda', /lavand|espliego|cantueso|tomillo|romero|aromatic|salvia|azafran|manzanilla|oregano|melisa/],
  ['vina', /\bvinas?\b|vined|\buvas?\b|\bvid(es)?\b|\bparra|garnacha|tempranillo|lupulo/],
  [
    'pradera',
    /prader|\bprados?\b|\bpastos?\b|pastiz|alfalfa|esparcet|trebol|\bveza|forraj|heno|ray.?grass|cesped/,
  ],
  ['barbecho', /barbech|rastroj|erial|descanso|cubierta/],
  ['monte', /\bmonte|pinar|\bpinos?\b|chop|alamo|bosque|forestal|dehesa|eucalipt|alcornoq|matorral/],
  [
    'huerta',
    /huert|hortali|horticol|verdura|tomat|pimient|lechug|escarol|cebol|\bajos?\b|puerro|\bcol(es)?\b|repollo|coliflor|brocoli|brecol|zanahori|calabaz|calabacin|melon|sandia|pepin|berenjen|espinac|acelg|alcachof|esparrag|judia|\balubia|guisant|\bhabas?\b|garbanz|lentej|rabano|nabo|apio|\bcardo|borraja|\bfres(a|as|on|ones)\b|canonig|rucula|perejil|albahaca/,
  ],
];

/** Dibujo que corresponde al nombre de un cultivo, o `null` si no hay cultivo. */
export function cropFamily(name: string | null | undefined): CropFamily | null {
  if (!name?.trim()) return null;
  const plain = name.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
  return MATCHERS.find(([, pattern]) => pattern.test(plain))?.[0] ?? 'otro';
}
