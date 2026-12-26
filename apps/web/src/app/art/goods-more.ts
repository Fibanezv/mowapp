import { chance, type Point } from './layer';
import { type Sheet, spin, tractor } from './scenes';

/* Dibujos de artículos que solo aparecen si alguien los elige. */

interface Pile {
  dx: number;
  dy: number;
  draw: (s: Sheet, x: number, y: number, i: number) => void;
}
type PileName = 'cestas' | 'balas' | 'semilleros' | 'botellas' | 'bobinas' | 'maquinaria';

/** Vistos desde arriba y repetidos en el suelo, como los automáticos. */
export const PILES: Record<PileName, Pile> = {
  cestas: {
    dx: 30,
    dy: 27,
    draw(s, x, y, i) {
      s.dots([[x + 1.6, y + 2]], 25, 'shade', 0.26);
      s.dots([[x, y]], 25, 'wood-dark');
      s.dots([[x, y]], 22.4, 'wood');
      s.dots([[x, y]], 19, 'hollow');
      const fruit: Point[] = [];
      for (let k = 0; k < 9; k++) {
        const turn = k * 2.4 + i;
        const reach = 1.4 + Math.sqrt(k) * 2.2;
        fruit.push([x + Math.cos(turn) * reach, y + Math.sin(turn) * reach]);
      }
      const [tone, light] = i % 2 ? ['red', 'red-light'] : ['tree', 'tree-light'];
      s.dots(fruit, 5.4, tone!);
      s.dots(
        fruit.map(([a, b]) => [a - 0.8, b - 0.9]),
        2,
        light!,
      );
      s.path(`M${x - 11.6} ${y}Q${x} ${y - 5} ${x + 11.6} ${y}`, 'wood-dark', 2.2);
      s.path(`M${x - 11.6} ${y - 0.4}Q${x} ${y - 5.4} ${x + 11.6} ${y - 0.4}`, 'wood', 1.2);
    },
  },
  balas: {
    dx: 34,
    dy: 27,
    draw(s, x, y, i) {
      const turn = i % 2 ? 5 : -5;
      const at = spin(x, y, turn);
      s.box(x, y, 29, 19, 'straw-dark', turn, { round: 3, lift: 1.8 });
      s.box(...at(-0.4, -0.5), 27, 17, 'straw', turn, { round: 3 });
      for (let k = 0; k < 14; k++) {
        const a = (chance(i, k) - 0.5) * 21;
        const b = (chance(k, i) - 0.5) * 12;
        s.line([at(a, b), at(a + 3.4, b + (chance(k, i + 7) - 0.5) * 1.6)], 'straw-dark', 0.6, 0.8);
      }
      for (const side of [-5.4, 5.4]) s.line([at(side, -8.8), at(side, 8.8)], 'machine', 0.8);
    },
  },
  semilleros: {
    dx: 34,
    dy: 27,
    draw(s, x, y, i) {
      const turn = -4;
      const at = spin(x, y, turn);
      s.box(x, y, 29, 20, 'dark', turn, { round: 2, lift: 1.4 });
      const cells: Point[] = [];
      for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) cells.push(at(a * 5.4, b * 5.8));
      s.dots(cells, 4.7, 'hollow');
      const grown = cells.filter((_, k) => chance(i, k) > 0.1);
      for (const turned of [0, 2.1, 4.2])
        s.dots(
          grown.map(([a, b]) => [a + Math.cos(turned) * 1.1, b + Math.sin(turned) * 1.1]),
          2.1,
          turned ? 'tree-light' : 'tree',
        );
    },
  },
  botellas: {
    dx: 19,
    dy: 44,
    draw(s, x, y, i) {
      const at = spin(x, y, i % 2 ? 2 : -2);
      const tone = i % 3 ? 'machine' : 'black';
      s.area([at(-5, -6), at(5, -6), at(5, 17), at(-5, 17)], tone, { round: 2.6, lift: 1.6 });
      s.area([at(-5, -6), at(-1.6, -12), at(-1.6, -17), at(1.6, -17), at(1.6, -12), at(5, -6)], tone, {
        round: 1.6,
      });
      s.line([at(0, -18), at(0, -20)], 'straw-dark', 3.6);
      s.box(...at(0, 6), 10.4, 11, 'pale', i % 2 ? 2 : -2);
      s.line([at(-2.6, 4), at(2.6, 4)], tone, 1);
      s.line([at(-2.6, 7), at(1, 7)], tone, 0.8);
      s.line([at(-4, -4), at(-4, -0.6)], 'machine-light', 1.1, 0.8);
    },
  },
  bobinas: {
    dx: 28,
    dy: 26,
    draw(s, x, y, i) {
      const [tone, light] = i % 2 ? ['straw-dark', 'straw'] : ['machine', 'machine-light'];
      s.dots([[x + 1.6, y + 2]], 23, 'shade', 0.26);
      s.dots([[x, y]], 23, tone!);
      for (const r of [10, 8.2, 6.4])
        s.path(`M${x - r} ${y}a${r} ${r} 0 10${r * 2} 0a${r} ${r} 0 10${-r * 2} 0`, light!, 0.6, 0.8);
      s.dots([[x, y]], 8.6, 'pale-dark');
      s.dots([[x, y]], 5, 'hollow');
    },
  },
  maquinaria: {
    dx: 62,
    dy: 48,
    draw: (s, x, y, i) => tractor(s, x, y, i % 2 ? -8 : 172, 1.25),
  },
};

const curve = (s: Sheet, d: string, fill: string, o?: number) => s.add({ d, fill, o });
/** Fondo plano con un círculo que recoge la pieza. */
function stage(s: Sheet, ground: string, disc: string) {
  s.box(80, 50, 200, 140, ground);
  s.dots([[80, 50]], 78, disc);
}
type FrontName =
  'tarro' | 'aceite' | 'garrafa' | 'paquete' | 'manzana' | 'racimo' | 'espiga' | 'gota' | 'brote';

/** Una sola pieza vista de frente, en tintas planas. Cabe en el centro, que es lo que enseña la miniatura. */
export const FRONT: Record<FrontName, (s: Sheet) => void> = {
  tarro(s) {
    stage(s, 'flat-sand', 'flat-ochre');
    s.area(
      [
        [68, 39],
        [92, 39],
        [92, 68],
        [68, 68],
      ],
      'glass',
      { round: 5 },
    );
    s.area(
      [
        [69, 46],
        [91, 46],
        [91, 67],
        [69, 67],
      ],
      'citricos-fruit',
      { round: 4 },
    );
    s.box(80, 34, 25, 6, 'flat-earth', 0, { round: 2 });
    s.box(80, 56, 20, 13, 'pale', 0, { round: 1 });
    s.line(
      [
        [75, 54],
        [85, 54],
      ],
      'flat-earth',
      1.4,
    );
    s.line(
      [
        [77, 58.5],
        [83, 58.5],
      ],
      'flat-earth',
      1,
    );
  },
  aceite(s) {
    stage(s, 'flat-green', 'flat-pale');
    curve(
      s,
      'M72 70V48C72 43 77 42 77 36V31H83V36C83 42 88 43 88 48V70Q88 72 86 72H74Q72 72 72 70Z',
      'flat-leaf',
    );
    s.box(80, 29, 7.4, 4.6, 'straw-dark', 0, { round: 1 });
    s.box(80, 58, 16, 14, 'pale');
    s.path('M75.5 61Q80 60 84 54.5', 'flat-leaf', 0.9);
    s.dots(
      [
        [77.6, 57],
        [82.6, 60],
      ],
      3.4,
      'olivar-leaf',
    );
    s.line(
      [
        [75, 48],
        [75, 46.5],
      ],
      'flat-green',
      1.6,
    );
  },
  garrafa(s) {
    stage(s, 'flat-sand', 'flat-green');
    s.area(
      [
        [66, 43],
        [94, 43],
        [94, 69],
        [66, 69],
      ],
      'pale',
      { round: 5 },
    );
    s.path('M72 40V34Q72 31 75 31H84Q87 31 87 34V40', 'pale', 3.4);
    s.box(92, 36.4, 6, 5, 'machine', 0, { round: 1 });
    s.box(80, 57, 22, 14, 'machine', 0, { round: 1.4 });
    s.line(
      [
        [73, 54.5],
        [87, 54.5],
      ],
      'pale',
      1.5,
    );
    s.line(
      [
        [73, 59],
        [82, 59],
      ],
      'pale',
      1.1,
    );
  },
  paquete(s) {
    stage(s, 'flat-ochre', 'flat-pale');
    curve(s, 'M67 36Q80 33 93 36L95 69Q80 73 65 69Z', 'flat-earth');
    curve(s, 'M66 31.5H94L93 37Q80 34.4 67 37Z', 'barbecho-dark');
    s.line(
      [
        [69, 34],
        [91, 34],
      ],
      'pale',
      0.8,
    );
    s.box(80, 53, 17, 17, 'pale', 0, { round: 1.4 });
    s.path('M80 60V50', 'flat-leaf', 1.2);
    for (const y of [48, 51.5, 55])
      for (const side of [-1, 1])
        s.path(
          `M80 ${y + 2.4}Q${80 + side * 3.6} ${y + 1.4} ${80 + side * 3.6} ${y - 1.4}`,
          'flat-leaf',
          1.4,
        );
  },
  manzana(s) {
    stage(s, 'flat-green', 'flat-pale');
    curve(s, 'M80 41C74 36 64 39 64 51S72 72 80 69C88 72 96 63 96 51S86 36 80 41Z', 'red');
    curve(s, 'M69 47C70 43 73 42 75 42.4C72 44 70.6 47 70.4 51C69.4 51 68.6 49 69 47Z', 'red-light');
    s.path('M80 42Q80 36 83 32', 'flat-earth', 1.6);
    curve(s, 'M82 37C85 31 91 31 94 33C92 37 87 39.5 82 37Z', 'flat-leaf');
  },
  racimo(s) {
    stage(s, 'flat-sand', 'flat-pale');
    s.path('M80 40Q80 34 77 30', 'flat-earth', 1.8);
    curve(s, 'M80 38C82 31 91 29 96 33C95 40 87 43 80 38Z', 'flat-leaf');
    const grapes: Point[] = [];
    [4, 5, 4, 3, 2, 1].forEach((count, row) => {
      for (let k = 0; k < count; k++) grapes.push([80 + (k - (count - 1) / 2) * 6.2, 43 + row * 5.3]);
    });
    s.dots(grapes, 6.8, 'lavanda-leaf');
    s.dots(
      grapes.map(([x, y]) => [x - 1, y - 1.1]),
      2,
      'lavanda-light',
    );
  },
  espiga(s) {
    stage(s, 'flat-leaf', 'flat-green');
    s.path('M80 73Q79 58 80 36', 'cereal-track', 1.4);
    for (let i = 0; i < 6; i++) {
      const y = 58 - i * 4.6;
      for (const side of [-1, 1]) {
        curve(
          s,
          `M80 ${y}Q${80 + side * 7.4} ${y - 1} ${80 + side * 7} ${y - 8}Q${80 + side} ${y - 6} 80 ${y}Z`,
          side < 0 ? 'cereal-pale' : 'cereal-ground',
        );
        s.path(`M${80 + side * 7} ${y - 8}L${80 + side * 10} ${y - 13}`, 'cereal-pale', 0.6);
      }
    }
    curve(s, 'M80 35Q76.6 30 80 25Q83.4 30 80 35Z', 'cereal-pale');
  },
  gota(s) {
    stage(s, 'flat-pale', 'arrozal-pale');
    curve(s, 'M80 28C86 38 94 46 94 56A14 14 0 0166 56C66 46 74 38 80 28Z', 'arrozal-ground');
    s.path('M72 57A8 8 0 0077.6 64', 'arrozal-pale', 2.2);
  },
  brote(s) {
    stage(s, 'flat-ochre', 'flat-pale');
    curve(s, 'M69 58H91L88.6 72H71.4Z', 'tile');
    s.box(80, 58, 25, 4.6, 'tile-dark', 0, { round: 1 });
    s.path('M80 56V42', 'flat-leaf', 1.8);
    curve(s, 'M80 46C70 47 65 41 64.6 34C73 33 79.6 37 80 46Z', 'flat-green');
    curve(s, 'M80 42C80 34 86 28.6 95 29C95 38 89 43 80 42Z', 'flat-leaf');
  },
};

/** Velo del modo oscuro: las tintas planas no tienen otra versión. */
export const veil = (s: Sheet) => s.add({ d: 'M-20 -20H180V120H-20z', fill: 'night', o: 'night' });
