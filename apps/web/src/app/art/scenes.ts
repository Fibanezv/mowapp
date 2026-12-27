import type { CropFamily } from '@mowapp/shared';
import { field } from './field';
import { chance, closed, type Layer, n, type Point } from './layer';

/* Ilustraciones. Todo se ve desde arriba, como las parcelas, y ocupa 160 × 100. */

/** `orders` y `customers` son para las secciones de ventas; `costs`, para la de costes. */
export const SCENES = ['plots', 'work', 'harvest', 'store', 'team', 'orders', 'customers', 'costs'] as const;
export type SceneName = (typeof SCENES)[number];

interface Shape {
  /** Grosor del borde del mismo color, que redondea las esquinas. */
  round?: number;
  /** Altura sobre el suelo: desplaza la sombra. */
  lift?: number;
  o?: number;
}

export class Sheet {
  readonly layers: Layer[] = [];
  add(...layers: Layer[]) {
    this.layers.push(...layers);
    return this;
  }
  field(corners: Point[], cover: CropFamily | null, angle: number, zoom = 1) {
    return this.add(...field(corners, cover, angle, zoom));
  }
  area(points: Point[], fill: string, { round = 0, lift = 0, o }: Shape = {}) {
    if (lift)
      this.add({
        d: closed(points.map(([x, y]) => [x + lift, y + lift * 1.25])),
        fill: 'shade',
        stroke: 'shade',
        w: round,
        o: 0.26,
      });
    return this.add({ d: closed(points), fill, stroke: round ? fill : undefined, w: round, o });
  }
  /** Rectángulo por su centro, girado `turn` grados. */
  box(x: number, y: number, w: number, h: number, fill: string, turn = 0, shape: Shape = {}) {
    const r = shape.round ?? 0;
    return this.area(around(x, y, w - r, h - r, turn), fill, shape);
  }
  dots(points: Point[], size: number, stroke: string, o?: number) {
    return this.add({ d: points.map(([x, y]) => `M${n(x)} ${n(y)}h0`).join(''), stroke, w: size, o });
  }
  line(points: Point[], stroke: string, w: number, o?: number) {
    return this.add({
      d: points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(''),
      stroke,
      w,
      o,
    });
  }
  path(d: string, stroke: string, w: number, o?: number) {
    return this.add({ d, stroke, w, o });
  }
}

export function spin(x: number, y: number, turn: number) {
  const a = (turn * Math.PI) / 180;
  return (dx: number, dy: number): Point => [
    x + dx * Math.cos(a) - dy * Math.sin(a),
    y + dx * Math.sin(a) + dy * Math.cos(a),
  ];
}
function around(x: number, y: number, w: number, h: number, turn: number): Point[] {
  const at = spin(x, y, turn);
  return [at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)];
}

/** Tractor que mira hacia la derecha cuando `turn` es 0. */
export function tractor(s: Sheet, x: number, y: number, turn: number, k = 1) {
  const at = spin(x, y, turn);
  const part = (dx: number, dy: number, w: number, h: number, fill: string, shape: Shape = {}) =>
    s.box(...at(dx * k, dy * k), w * k, h * k, fill, turn, { ...shape, round: (shape.round ?? 1) * k });
  for (const side of [-1, 1]) {
    part(-6, side * 7.4, 11, 4.4, 'dark', { round: 1.6, lift: 1.4 });
    part(9.5, side * 5.6, 6.6, 2.8, 'dark', { round: 1.2, lift: 1.2 });
  }
  part(9, 0, 1.6, 9, 'dark', { round: 0.4 });
  part(6, 0, 16, 6.4, 'machine', { round: 1.8, lift: 1.6 });
  part(6.5, -1.2, 12, 1.2, 'machine-light', { round: 1 });
  s.dots([at(5 * k, 2 * k)], 1.5 * k, 'dark');
  part(-5.5, 0, 11, 10.5, 'glass', { round: 1.6, lift: 1.6 });
  part(-6, 0, 9, 9.4, 'pale', { round: 2 });
  part(-6, 0, 5.4, 5.6, 'pale-dark', { round: 1.6 });
}

type Load = 'black' | 'red' | 'huerta' | 'straw' | null;
/** Color del fruto y de su brillo. */
export type Fruit = [base: string, light: string];
const FRUITS: Record<NonNullable<Load>, Fruit> = {
  black: ['black', 'black-light'],
  red: ['red', 'red-light'],
  huerta: ['tree', 'tree-light'],
  straw: ['straw-dark', 'straw'],
};
export function crate(s: Sheet, x: number, y: number, turn: number, load: Load | Fruit, k = 1) {
  s.box(x, y, 16 * k, 12 * k, 'wood', turn, { round: 1.4 * k, lift: 1.5 * k });
  s.box(x, y, 13 * k, 9 * k, 'hollow', turn, { round: 0.8 * k });
  const at = spin(x, y, turn);
  if (!load) {
    for (const dy of [-2.7, 0, 2.7])
      s.line([at(-5.8 * k, dy * k), at(5.8 * k, dy * k)], 'wood-dark', 1.7 * k);
    return;
  }
  const points: Point[] = [];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++)
      points.push(
        at(
          (i - 2) * 2.7 * k + (chance(i, j) - 0.5) * k,
          (j - 1) * 2.8 * k + (chance(j, i + 9) - 0.5) * 0.8 * k,
        ),
      );
  const [base, light] = typeof load === 'string' ? FRUITS[load] : load;
  s.dots(points, 3.3 * k, base);
  s.dots(
    points.map(([px, py]) => [px - 0.5 * k, py - 0.6 * k]),
    1.5 * k,
    light,
  );
}

function hat(s: Sheet, x: number, y: number, k = 1, band = 'machine') {
  s.dots([[x + 1.6 * k, y + 2 * k]], 15 * k, 'shade', 0.26);
  s.dots([[x, y]], 15 * k, 'straw');
  s.path(ring(x, y, 5.9 * k), 'straw-dark', 0.5 * k, 0.7);
  s.dots([[x, y]], 8.6 * k, band);
  s.dots([[x, y]], 7 * k, 'straw');
  s.dots([[x - 0.8 * k, y - 0.9 * k]], 3 * k, 'pale', 0.5);
}
const ring = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 10${n(r * 2)} 0a${n(r)} ${n(r)} 0 10${n(-r * 2)} 0`;

function pallet(s: Sheet, x: number, y: number, turn: number) {
  s.box(x, y, 24, 18, 'wood-dark', turn, { lift: 1.2 });
  const at = spin(x, y, turn);
  for (let i = -2; i <= 2; i++) s.box(...at(0, i * 3.8), 24, 2.7, 'wood', turn);
}

/** Copas sueltas, para caminos y lindes. */
export function shrubs(s: Sheet, points: [number, number, number][]) {
  for (const [x, y, r] of points) {
    s.dots([[x + r * 0.35, y + r * 0.45]], r * 2, 'shade', 0.26);
    const lobes = [0, 1, 2, 3, 4].map((i): Point => {
      const a = i * 1.26 + x;
      return [x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45];
    });
    s.dots(lobes, r * 1.25, 'tree');
    s.dots([[x - r * 0.25, y - r * 0.3]], r * 0.85, 'tree-light', 0.8);
    s.dots([[x - r * 0.45, y - r * 0.5]], r * 0.34, 'tree-light');
  }
}

/** Camino de tierra con sus dos rodadas. */
export function road(s: Sheet, d: string, w: number) {
  s.path(d, 'wild', w * 1.35);
  s.path(d, 'road', w);
  s.path(d, 'rut', w * 0.62, 0.8);
  s.path(d, 'road', w * 0.34);
}

export function stream(s: Sheet, d: string, w: number) {
  s.path(d, 'wild-dark', w * 1.28);
  s.path(d, 'water-deep', w);
  s.path(d, 'water', w * 0.6);
}

export function house(s: Sheet, x: number, y: number, turn: number, k = 1) {
  const at = spin(x, y, turn);
  s.box(x, y, 24 * k, 16 * k, 'tile-dark', turn, { lift: 2.2 * k });
  s.box(...at(0, -4 * k), 24 * k, 8 * k, 'tile', turn);
  for (let i = -5; i <= 5; i++) {
    s.line([at(i * 2.2 * k, -7.6 * k), at(i * 2.2 * k, -0.4 * k)], 'tile-dark', 0.35 * k, 0.6);
    s.line([at(i * 2.2 * k, 0.6 * k), at(i * 2.2 * k, 7.6 * k)], 'tile', 0.35 * k, 0.6);
  }
  s.line([at(-12 * k, 0), at(12 * k, 0)], 'road', 0.8 * k);
  s.box(...at(6 * k, -3.6 * k), 2.6 * k, 2.6 * k, 'pale', turn, { lift: 0.8 * k });
}

export function shed(s: Sheet, x: number, y: number, w: number, h: number, turn: number) {
  const at = spin(x, y, turn);
  s.box(x, y, w, h, 'tin-dark', turn, { lift: 2.4 });
  s.box(...at(0, -h / 4), w, h / 2, 'tin', turn);
  const ribs = Math.round(w / 3);
  for (let i = 1; i < ribs; i++)
    s.line([at((i / ribs - 0.5) * w, -h / 2), at((i / ribs - 0.5) * w, h / 2)], 'floor-line', 0.35, 0.7);
  s.line([at(-w / 2, 0), at(w / 2, 0)], 'pale', 0.9);
}

/** La misma parcela irregular sirve de base a casi todas. */
const BASE: Point[] = [
  [8, 14],
  [148, 6],
  [154, 84],
  [14, 95],
];

const DRAW: Record<SceneName, (s: Sheet) => void> = {
  plots(s) {
    s.field(BASE, null, -3, 0.9);
    const stakes: Point[] = [
      [38, 72],
      [32, 32],
      [84, 22],
      [128, 34],
      [122, 74],
    ];
    s.line(
      stakes.map(([x, y]) => [x + 1, y + 1.6]),
      'shade',
      0.9,
      0.25,
    );
    s.line(stakes, 'pale', 1.1);
    for (const [x, y] of stakes) {
      s.line(
        [
          [x, y],
          [x + 4, y + 5],
        ],
        'shade',
        2,
        0.28,
      );
      s.dots([[x, y]], 4.6, 'machine');
      s.dots([[x - 0.6, y - 0.7]], 1.8, 'machine-light');
    }
    // El cordel que falta por tender.
    s.dots(
      [0, 1, 2, 3].map((i): Point => [110 - i * 3.2, 77 + (i % 2) * 1.6]),
      5.5,
      'shade',
      0.1,
    );
    s.dots([[108, 78]], 8, 'pale');
    s.path(ring(108, 78, 2.2), 'pale-dark', 1);
    s.line(
      [
        [122, 74],
        [112, 77],
      ],
      'pale',
      1.1,
    );
  },
  work(s) {
    s.field([BASE[0]!, [148, 6], [150.4, 38], [10.6, 48]], 'cereal', -4, 0.72);
    s.field([[10.6, 48], [150.4, 38], BASE[2]!, BASE[3]!], 'barbecho', -4, 0.85);
    s.box(60.5, 45, 5, 17, 'dark', -4, { round: 1, lift: 1.4 });
    s.box(60, 45, 2, 19, 'red', -4, { round: 1 });
    s.box(66, 44.6, 10, 1.6, 'dark', -4);
    tractor(s, 82, 43.4, -4, 1.12);
  },
  harvest(s) {
    s.field(BASE, null, -3, 0.9);
    const loads: [number, number, Load][] = [
      [41, 34, 'black'],
      [66, 32, 'huerta'],
      [91, 30.5, 'straw'],
      [44, 57, 'red'],
      [69, 55, 'huerta'],
      [94, 53.5, null],
      [122, 41, null],
    ];
    for (const [x, y, load] of loads) crate(s, x, y, load || x < 100 ? -4 : 9, load, 1.35);
    s.dots(
      [
        [118, 66],
        [122, 64],
        [120, 69],
      ],
      4,
      'shade',
      0.25,
    );
    s.dots(
      [
        [117, 65],
        [121, 63],
        [119, 68],
      ],
      3.8,
      'red',
    );
    s.dots(
      [
        [116.4, 64.2],
        [120.4, 62.2],
        [118.4, 67.2],
      ],
      1.5,
      'red-light',
    );
  },
  store(s) {
    s.area(BASE, 'floor', { round: 3 });
    for (let i = 1; i < 5; i++)
      s.line(
        [
          [8 + i * 28, 13 - i * 1.6],
          [14 + i * 28, 94 - i * 2.2],
        ],
        'floor-line',
        0.7,
      );
    s.line(
      [
        [11, 54],
        [151, 45],
      ],
      'floor-line',
      0.7,
    );
    pallet(s, 38, 34, -4);
    pallet(s, 70, 32, -4);
    pallet(s, 41, 66, -4);
    pallet(s, 73, 64, -4);
    for (const [x, y, k] of [
      [34, 31, 0],
      [42.5, 30.4, 1],
      [34.6, 38, 2],
      [43, 37.4, 3],
    ] as const) {
      s.box(x, y, 8, 6.2, 'pale-dark', -4 + (k % 2) * 7, { round: 2, lift: 0.8 });
      s.box(x - 0.4, y - 0.4, 5.4, 3.6, 'pale', -4 + (k % 2) * 7, { round: 1.8 });
      s.line(
        [
          [x - 1.6, y],
          [x + 1.2, y - 0.2],
        ],
        'machine',
        0.9,
      );
    }
    for (const [x, y] of [
      [108, 28],
      [120, 27],
      [109, 40],
    ]) {
      s.dots([[x! + 1.4, y! + 1.8]], 10.5, 'shade', 0.26);
      s.dots([[x!, y!]], 10.5, 'machine');
      s.path(ring(x!, y!, 4.2), 'machine-light', 0.7);
      s.dots([[x! + 2, y! - 1.8]], 1.5, 'dark');
    }
    crate(s, 118, 66, -4, null, 1.3);
  },
  orders(s) {
    s.field(BASE, null, -3, 0.9);
    const turn = -4;
    const at = spin(96, 47, turn);
    s.box(96, 47, 66, 30, 'pale', turn, { round: 5, lift: 2.6 });
    s.box(...at(-4, 0), 46, 25, 'pale-dark', turn, { round: 3 });
    s.box(...at(-4, -0.8), 43, 21, 'pale', turn, { round: 3 });
    for (let i = -2; i <= 2; i++) s.line([at(-4 + i * 8, -9), at(-4 + i * 8, 9)], 'pale-dark', 0.7);
    s.area([at(21, -11), at(28, -12), at(28, 12), at(21, 11)], 'glass', { round: 1.6 });
    for (const side of [-1, 1]) {
      s.box(...at(24, side * 16.6), 3, 4, 'dark', turn, { round: 1 });
      s.line([at(-33, side * 13.6), at(-43, side * 17)], 'pale-dark', 2);
    }
    crate(s, 47, 50.5, -4, 'huerta', 1.15);
    crate(s, 31, 44, 8, 'red', 1.15);
    crate(s, 33, 64, -9, 'straw', 1.15);
  },
  customers(s) {
    s.field(BASE, null, -3, 0.9);
    const stall = (x: number, y: number, tone: string) => {
      const turn = -4;
      const at = spin(x, y, turn);
      s.box(x, y, 46, 26, 'pale', turn, { lift: 3 });
      for (let i = 0; i < 4; i++) s.box(...at(-17.25 + i * 11.5, 0), 5.75, 26, tone, turn);
      s.box(...at(0, 6.5), 46, 13, 'shade', turn, { o: 0.12 });
      s.line([at(-23, 0), at(23, 0)], 'pale-dark', 0.8);
    };
    crate(s, 38, 51, -4, 'red', 0.95);
    crate(s, 54, 50, -4, 'huerta', 0.95);
    crate(s, 100, 47, -4, 'straw', 0.95);
    crate(s, 116, 46, -4, 'black', 0.95);
    stall(46, 34, 'machine');
    stall(108, 29.6, 'tile');
    hat(s, 48, 69, 1);
    hat(s, 66, 73, 1, 'tile-dark');
    hat(s, 112, 65, 1, 'dark');
  },
  costs(s) {
    s.area(BASE, 'floor', { round: 3 });
    const bill = (x: number, y: number, turn: number, tone: string) => {
      const at = spin(x, y, turn);
      s.box(x, y, 24, 31, 'pale', turn, { round: 1, lift: 1.2 });
      s.box(...at(-4, -10.5), 11, 3.4, tone, turn, { round: 1 });
      for (let i = 0; i < 4; i++) {
        s.line([at(-9, -4 + i * 3.6), at(3, -4 + i * 3.6)], 'pale-dark', 1);
        s.line([at(6, -4 + i * 3.6), at(9, -4 + i * 3.6)], 'pale-dark', 1);
      }
      s.line([at(3, 11.6), at(9, 11.6)], tone, 1.6);
    };
    bill(43, 48, -9, 'tile');
    bill(64, 45, 5, 'machine');
    const at = spin(92, 45, -4);
    s.box(92, 45, 21, 29, 'dark', -4, { round: 2.4, lift: 1.8 });
    s.box(...at(0, -9.2), 16, 5.4, 'glass', -4, { round: 1 });
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        s.box(...at(-6 + i * 4, -2.6 + j * 4.3), 2.8, 2.8, i === 3 ? 'tile' : 'pale', -4, { round: 0.8 });
    for (const [x, y] of [
      [113, 38],
      [122, 47],
      [111, 53],
    ] as const) {
      s.dots([[x + 1, y + 1.3]], 9, 'shade', 0.26);
      s.dots([[x, y]], 9, 'straw-dark');
      s.dots([[x, y]], 6.4, 'straw');
    }
  },
  team(s) {
    s.field(BASE, 'huerta', -4, 1.55);
    hat(s, 52, 40, 1.25);
    hat(s, 80, 58, 1.25, 'tile-dark');
    hat(s, 112, 36, 1.25, 'dark');
    s.line(
      [
        [91, 71],
        [103, 53],
      ],
      'shade',
      1.6,
      0.25,
    );
    s.line(
      [
        [90, 69],
        [102, 51],
      ],
      'wood',
      1.6,
    );
    s.line(
      [
        [98.5, 48.6],
        [105.5, 53.2],
      ],
      'dark',
      2.2,
    );
  },
};

/** Ilustración para una pantalla vacía o un aviso. */
export function scene(name: SceneName): Layer[] {
  const s = new Sheet();
  DRAW[name](s);
  return s.layers.filter((l) => l.d);
}

type Plot = [cover: CropFamily | null, angle: number, corners: Point[]];

/** Parcelas de la finca de la página de acceso: 100 × 140. */
const FARM: Plot[] = [
  [
    'olivar',
    -4,
    [
      [-6, -6],
      [48, -6],
      [44, 34],
      [-6, 30],
    ],
  ],
  [
    'cereal',
    82,
    [
      [53, -6],
      [106, -6],
      [106, 38],
      [49, 35],
    ],
  ],
  [
    'vina',
    6,
    [
      [-6, 35],
      [43, 39],
      [38, 78],
      [-6, 70],
    ],
  ],
  [
    'almendro',
    5,
    [
      [48, 40],
      [84, 43],
      [80, 76],
      [43, 74],
    ],
  ],
  [
    'huerta',
    12,
    [
      [-6, 75],
      [37, 83],
      [34, 112],
      [-6, 106],
    ],
  ],
  [
    'lavanda',
    -84,
    [
      [60, 82],
      [81, 81],
      [83, 146],
      [52, 146],
      [54, 104],
    ],
  ],
  [
    'encinar',
    7,
    [
      [-6, 111],
      [48, 116],
      [46, 146],
      [-6, 146],
    ],
  ],
  [
    'barbecho',
    85,
    [
      [95, 44],
      [106, 45],
      [106, 146],
      [92, 146],
      [90, 80],
    ],
  ],
];

/** Finca inventada, en vertical, para la página de acceso. */
export function farmland(): Layer[] {
  const s = new Sheet();
  s.area(
    [
      [-6, -6],
      [106, -6],
      [106, 146],
      [-6, 146],
    ],
    'wild',
  );
  stream(s, 'M91 -6C84 20 92 34 88 52S84 90 87 108 86 134 89 148', 4.4);
  road(s, 'M50.5 -6L45.5 37 40 80 36 112', 3.2);
  road(s, 'M-6 32.5L45.5 37 106 41', 2.8);
  road(s, 'M40 79.5L84 79', 2.6);
  road(s, 'M36 113L51 115 49 148', 2.6);
  for (const [cover, angle, corners] of FARM) s.field(corners, cover, angle, 1.5);
  house(s, 47.5, 92.5, 8, 0.56);
  shed(s, 45, 106, 12, 9, 8);
  shrubs(s, [
    [56, 88, 2.2],
    [41.5, 86.5, 1.8],
    [55, 99, 1.8],
    [92, 60, 2.4],
    [84.5, 68, 1.8],
    [83, 100, 1.8],
    [91, 118, 2.2],
    [47, 38, 1.8],
    [36.5, 115.5, 1.8],
    [92, 24, 2],
  ]);
  tractor(s, 48.5, 21, 97, 0.14);
  return s.layers.filter((l) => l.d);
}
