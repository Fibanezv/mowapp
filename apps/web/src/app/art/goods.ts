import { cropFamily, type CropFamily, type GoodsDesign, type ItemCategory } from '@mowapp/shared';
import { FRONT, PILES, veil } from './goods-more';
import type { Layer, Point } from './layer';
import { crate, type Fruit, Sheet, spin } from './scenes';

/* Lo que se guarda, visto desde arriba en el suelo del almacén. Llena 160 × 100. */

export const GOODS = ['crates', 'sacks', 'drums', 'boxes', 'tools'] as const;
export type GoodsKind = (typeof GOODS)[number];
export interface Good {
  name: string;
  category: ItemCategory;
  unit: string;
  crop: string | null;
  /** El elegido a mano. */
  design?: GoodsDesign | null;
}

const LIQUID = /^(ml|cl|dl|l|hl|litros?|m3|m³)$/i;
const WEIGHT = /^(mg|g|kg|t|kilos?|toneladas?|sacos?)$/i;

/** Las herramientas, sueltas; lo líquido, en bidones; lo cosechado, en cajas, y lo demás, según se mida. */
export function goodsKind({ category, unit }: Pick<Good, 'category' | 'unit'>): GoodsKind {
  if (category === 'material') return 'tools';
  if (LIQUID.test(unit)) return 'drums';
  if (category === 'cosecha') return 'crates';
  return WEIGHT.test(unit) ? 'sacks' : 'boxes';
}

const FRUIT: Partial<Record<CropFamily, Fruit>> = {
  encinar: ['black', 'black-light'],
  olivar: ['huerta-deep', 'huerta-leaf'],
  almendro: ['barbecho-dark', 'barbecho-pale'],
  frutales: ['red', 'red-light'],
  vina: ['lavanda-leaf', 'lavanda-light'],
  lavanda: ['lavanda-stem', 'lavanda-light'],
  cereal: ['straw-dark', 'straw'],
  maiz: ['girasol-head', 'maiz-tassel'],
  girasol: ['girasol-seed', 'girasol-head'],
  patata: ['patata-dark', 'patata-pale'],
  pradera: ['straw-dark', 'straw'],
};
/** Color de los envases: el mismo siempre para cada artículo. */
const BRANDS = ['machine', 'tile', 'dark', 'straw-dark'];
const brand = (name: string) =>
  BRANDS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % BRANDS.length]!;

/** Filas al tresbolillo con una pieza justo en el centro. */
function spots(dx: number, dy: number): Point[] {
  const list: Point[] = [];
  for (let row = -2; row <= 2; row++)
    for (let col = -4; col <= 4; col++) list.push([80 + (col + (row % 2 ? 0.5 : 0)) * dx, 50 + row * dy]);
  return list.filter(([x, y]) => x > -dx && x < 160 + dx && y > -dy && y < 100 + dy);
}

function sack(s: Sheet, x: number, y: number, tone: string) {
  const turn = -4;
  const at = spin(x, y, turn);
  s.box(x, y, 27, 19, 'pale-dark', turn, { round: 6, lift: 1.4 });
  s.box(...at(-0.5, -0.6), 22, 14, 'pale', turn, { round: 5 });
  s.box(...at(0, 0), 11, 9, tone, turn, { round: 1.5 });
  s.line([at(-3, -1.5), at(3, -1.5)], 'pale', 1.2);
  s.line([at(-3, 1.5), at(1, 1.5)], 'pale', 1.2);
  for (const side of [-1, 1]) s.line([at(side * 11.6, -5.5), at(side * 11.6, 5.5)], 'straw-dark', 0.7);
}

function drum(s: Sheet, x: number, y: number, tone: string) {
  s.dots([[x + 1.6, y + 2]], 21, 'shade', 0.26);
  s.dots([[x, y]], 21, tone);
  s.dots([[x, y]], 18.4, 'pale', 0.28);
  s.dots([[x, y]], 16.8, tone);
  s.dots([[x + 4.4, y - 3.6]], 3.6, 'pale-dark');
  s.dots([[x - 4.6, y + 3.4]], 2, 'pale-dark');
}

function box(s: Sheet, x: number, y: number, tone: string) {
  const turn = -4;
  const at = spin(x, y, turn);
  s.box(x, y, 25, 19, 'wood', turn, { round: 1, lift: 1.6 });
  s.box(x, y, 25, 4, 'straw', turn);
  s.line([at(-12.5, 0), at(12.5, 0)], 'wood-dark', 0.5);
  s.box(...at(6.5, 6), 7, 4, 'pale', turn);
  s.line([at(4.4, 6), at(8.4, 6)], tone, 0.9);
}

const TOOLS: ((s: Sheet, x: number, y: number) => void)[] = [
  // Tijeras de podar.
  (s, x, y) => {
    const at = spin(x, y, 8);
    s.line([at(-1, 1), at(-5.5, 17)], 'machine', 3.4);
    s.line([at(1, 1), at(5.5, 17)], 'machine', 3.4);
    s.area([at(-2.6, 2), at(-4.6, -9), at(-0.6, -17), at(1.6, 1)], 'tin-dark', { round: 1 });
    s.area([at(2.6, 2), at(4.4, -8), at(1.4, -14), at(-0.4, 1)], 'glass', { round: 1 });
    s.dots([[x, y]], 3, 'dark');
  },
  // Pala.
  (s, x, y) => {
    const at = spin(x, y, -5);
    s.line([at(0, -20), at(0, 7)], 'wood', 2.6);
    s.line([at(-3.4, -20), at(3.4, -20)], 'wood-dark', 2.6);
    s.area([at(-5.4, 5), at(5.4, 5), at(5, 15), at(0, 21), at(-5, 15)], 'glass', { round: 2 });
    s.line([at(0, 6), at(0, 13)], 'tin', 1.2);
  },
  // Azada.
  (s, x, y) => {
    const at = spin(x, y, 5);
    s.line([at(0, -14), at(0, 21)], 'wood', 2.6);
    s.area([at(-7, -20), at(7, -20), at(5, -11.5), at(-5, -11.5)], 'dark', { round: 1.4 });
    s.line([at(-6, -19), at(6, -19)], 'tin-dark', 1.2);
  },
  // Rastrillo.
  (s, x, y) => {
    const at = spin(x, y, -4);
    s.line([at(0, -21), at(0, 13)], 'wood', 2.6);
    s.line([at(-8, 13), at(8, 13)], 'machine', 2.6);
    for (let i = -3; i <= 3; i++) s.line([at(i * 2.6, 13), at(i * 2.6, 20)], 'machine', 1.1);
  },
];

/** Lo que significa cada dibujo elegido, si es de los que también salen solos. */
const CHOSEN: Partial<Record<GoodsDesign, { kind: GoodsKind; fruit?: Fruit | 'red' | 'huerta' }>> = {
  'cajas-verdura': { kind: 'crates', fruit: 'huerta' },
  'cajas-rojo': { kind: 'crates', fruit: 'red' },
  'cajas-uva': { kind: 'crates', fruit: FRUIT.vina },
  'cajas-oliva': { kind: 'crates', fruit: FRUIT.olivar },
  'cajas-dorado': { kind: 'crates', fruit: FRUIT.cereal },
  'cajas-seco': { kind: 'crates', fruit: FRUIT.almendro },
  'cajas-patata': { kind: 'crates', fruit: FRUIT.patata },
  'cajas-trufa': { kind: 'crates', fruit: FRUIT.encinar },
  sacos: { kind: 'sacks' },
  bidones: { kind: 'drums' },
  carton: { kind: 'boxes' },
  herramientas: { kind: 'tools' },
};

export function goods(item: Good): Layer[] {
  const s = new Sheet();
  if (item.design && item.design in FRONT) {
    FRONT[item.design as keyof typeof FRONT](s);
    return veil(s).layers.filter((l) => l.d);
  }
  const chosen = item.design ? CHOSEN[item.design] : undefined;
  const kind = chosen?.kind ?? goodsKind(item);
  s.box(80, 50, 200, 140, 'floor');
  const tone = brand(item.name);
  if (kind === 'tools') {
    for (const [i, [x, y]] of spots(21, 50).entries()) TOOLS[i % TOOLS.length]!(s, x, y);
    return s.layers;
  }
  for (let y = -18; y < 120; y += 34)
    s.line(
      [
        [-10, y + 6],
        [170, y - 6],
      ],
      'floor-line',
      0.7,
    );
  if (item.design && item.design in PILES) {
    const { dx, dy, draw } = PILES[item.design as keyof typeof PILES];
    spots(dx, dy).forEach(([x, y], i) => draw(s, x, y, i));
    return s.layers.filter((l) => l.d);
  }
  const red = /tomat|pimient|fres(a|on)|sandia|sandía/i.test(`${item.name} ${item.crop}`);
  const fruit =
    chosen?.fruit ?? (red ? 'red' : (FRUIT[cropFamily(item.crop ?? item.name) ?? 'otro'] ?? 'huerta'));
  for (const [x, y] of kind === 'drums' ? spots(25, 23) : spots(33, 25)) {
    if (kind === 'crates') crate(s, x, y, -4, fruit, 1.75);
    else if (kind === 'sacks') sack(s, x, y, tone);
    else if (kind === 'drums') drum(s, x, y, tone);
    else box(s, x, y, tone);
  }
  return s.layers;
}
