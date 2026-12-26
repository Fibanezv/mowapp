import type { FarmDesign } from '@mowapp/shared';
import { veil } from './goods-more';
import { type Layer, n, type Point } from './layer';
import { house, road, shed, Sheet, shrubs, stream, tractor } from './scenes';

/* Paisajes de una finca: 160 × 100. Unos se ven desde arriba, como los planos, y otros de frente. */

const full = (s: Sheet, tone: string) => s.box(80, 50, 200, 140, tone);
/** Ladera de lado a lado que baja hasta el borde. */
const slope = (s: Sheet, heights: number[], tone: string) => {
  const step = 180 / (heights.length - 1);
  let d = `M-10 ${heights[0]}`;
  heights.slice(1).forEach((h, i) => {
    const x = -10 + i * step;
    d += `C${n(x + step / 2)} ${heights[i]} ${n(x + step / 2)} ${h} ${n(x + step)} ${h}`;
  });
  s.add({ d: `${d}V110H-10Z`, fill: tone });
};
const sky = (s: Sheet, sun: Point) => {
  full(s, 'flat-pale');
  s.dots([sun], 17, 'cereal-pale');
};
const treeline = (s: Sheet, points: Point[], size: number, tone: string) => {
  for (const [x, y] of points)
    s.line(
      [
        [x, y],
        [x, y + size * 0.7],
      ],
      'flat-earth',
      size * 0.14,
    );
  s.dots(points, size, tone);
};

const DRAW: Record<FarmDesign, (s: Sheet) => void> = {
  caserio(s) {
    full(s, 'wild');
    s.field(
      [
        [-8, -8],
        [66, -8],
        [60, 40],
        [-8, 46],
      ],
      'cereal',
      -6,
      1.8,
    );
    s.field(
      [
        [78, -8],
        [170, -8],
        [170, 34],
        [76, 40],
      ],
      'olivar',
      4,
      1.5,
    );
    s.field(
      [
        [-8, 56],
        [54, 50],
        [50, 110],
        [-8, 110],
      ],
      'vina',
      82,
      1.8,
    );
    s.field(
      [
        [106, 52],
        [170, 44],
        [170, 110],
        [104, 110],
      ],
      'huerta',
      -6,
      1.6,
    );
    road(s, 'M71 -8L68 46 60 110', 5);
    road(s, 'M68 46L170 38', 4.4);
    house(s, 84, 64, -8, 1.15);
    shed(s, 85, 87, 24, 13, -8);
    shrubs(s, [
      [70, 58, 4],
      [100, 72, 4.4],
      [66, 80, 3.4],
      [98, 48, 3.4],
      [101, 92, 3.6],
    ]);
  },
  naves(s) {
    full(s, 'road');
    s.field(
      [
        [-8, -8],
        [170, -8],
        [170, 18],
        [-8, 26],
      ],
      'barbecho',
      -3,
      1.8,
    );
    shed(s, 40, 52, 50, 24, -3);
    shed(s, 42, 82, 46, 20, -3);
    shed(s, 122, 46, 34, 20, 87);
    tractor(s, 86, 74, -20, 0.9);
    tractor(s, 118, 84, 165, 0.8);
    shrubs(s, [
      [8, 32, 4],
      [78, 28, 3.6],
      [150, 26, 4.6],
      [152, 88, 4.4],
      [6, 94, 4],
    ]);
  },
  rio(s) {
    full(s, 'wild');
    s.field(
      [
        [-8, -8],
        [70, -8],
        [52, 34],
        [58, 60],
        [38, 110],
        [-8, 110],
      ],
      'maiz',
      12,
      1.8,
    );
    s.field(
      [
        [104, -8],
        [170, -8],
        [170, 48],
        [92, 44],
      ],
      'pradera',
      -8,
      1.8,
    );
    s.field(
      [
        [94, 54],
        [170, 58],
        [170, 110],
        [72, 110],
      ],
      'frutales',
      5,
      1.5,
    );
    stream(s, 'M90 -10C82 14 64 24 73 48S70 88 52 112', 13);
    shrubs(s, [
      [78, 10, 4.4],
      [60, 30, 4.4],
      [85, 40, 4.6],
      [82, 62, 4],
      [58, 74, 4.4],
      [68, 96, 4.6],
      [98, 4, 3.8],
    ]);
  },
  balsa(s) {
    full(s, 'wild');
    s.field(
      [
        [-8, -8],
        [170, -8],
        [170, 14],
        [-8, 22],
      ],
      'girasol',
      -3,
      1.8,
    );
    s.field(
      [
        [-8, 80],
        [170, 74],
        [170, 110],
        [-8, 110],
      ],
      'patata',
      -2,
      1.8,
    );
    const pond = 'M44 36C60 24 106 22 118 38S116 68 88 69 36 66 36 52 38 40 44 36Z';
    s.add({ d: pond, fill: 'rut', stroke: 'rut', w: 7 });
    s.add({ d: pond, fill: 'water-deep' });
    s.add({ d: 'M50 40C64 31 101 29 111 41S106 61 86 62 44 60 44 51 46 43 50 40Z', fill: 'water' });
    for (const [x, y, w] of [
      [62, 44, 12],
      [88, 40, 9],
      [78, 54, 14],
    ] as const)
      s.line(
        [
          [x, y],
          [x + w, y - 0.6],
        ],
        'tin',
        0.8,
        0.7,
      );
    house(s, 142, 48, 6, 0.8);
    shrubs(s, [
      [22, 34, 5],
      [16, 58, 5.4],
      [30, 72, 4],
      [122, 66, 4.4],
      [104, 20, 3.8],
      [148, 68, 4.4],
    ]);
  },
  arboleda(s) {
    full(s, 'wild');
    s.field(
      [
        [-8, -8],
        [170, -8],
        [170, 110],
        [-8, 110],
      ],
      'monte',
      0,
      2,
    );
    road(s, 'M-10 82C34 70 48 60 72 58S120 40 170 22', 5);
    s.field(
      [
        [78, 64],
        [128, 50],
        [140, 84],
        [88, 96],
      ],
      'pradera',
      -16,
      1.8,
    );
    house(s, 100, 76, -16, 0.7);
  },
  colinas(s) {
    sky(s, [120, 26]);
    slope(s, [52, 38, 50, 34, 46], 'flat-sand');
    slope(s, [62, 58, 48, 60, 54], 'flat-ochre');
    treeline(
      s,
      [
        [38, 47],
        [46, 48],
        [54, 46.5],
      ],
      7,
      'flat-leaf',
    );
    slope(s, [66, 72, 62, 74, 66], 'flat-green');
    slope(s, [88, 78, 88, 80, 92], 'flat-leaf');
  },
  sierra(s) {
    sky(s, [44, 24]);
    s.area(
      [
        [-10, 70],
        [26, 36],
        [48, 52],
        [84, 16],
        [112, 46],
        [130, 34],
        [170, 68],
        [170, 110],
        [-10, 110],
      ],
      'flat-stone',
    );
    s.area(
      [
        [84, 16],
        [95, 28],
        [88, 31],
        [82, 27],
        [74, 30],
        [73, 27],
      ],
      'pale',
    );
    s.area(
      [
        [26, 36],
        [34, 42],
        [28, 44],
        [18, 43.6],
      ],
      'pale',
    );
    slope(s, [66, 58, 66, 56, 64], 'flat-green');
    treeline(
      s,
      [
        [20, 62],
        [29, 64],
        [128, 58],
        [137, 58],
        [146, 60],
      ],
      8,
      'flat-leaf',
    );
    slope(s, [82, 76, 84, 78, 84], 'flat-ochre');
  },
  llanura(s) {
    sky(s, [80, 46]);
    s.box(80, 80, 200, 62, 'flat-ochre');
    for (let i = -9; i <= 9; i++)
      s.line(
        [
          [80 + i * 5, 49.6],
          [80 + i * 26, 112],
        ],
        i % 3 ? 'flat-sand' : 'flat-earth',
        1.3,
        0.8,
      );
    treeline(
      s,
      [
        [12, 43],
        [19, 44],
        [140, 44],
        [149, 42.6],
      ],
      8,
      'flat-leaf',
    );
    s.line(
      [
        [-10, 50],
        [170, 50],
      ],
      'flat-green',
      2.4,
    );
  },
  vinedo(s) {
    sky(s, [34, 24]);
    slope(s, [44, 36, 46, 38, 44], 'flat-stone');
    slope(s, [54, 58, 48, 52, 50], 'flat-earth');
    for (let row = 0; row < 5; row++) {
      const y = 62 + row * 9.4;
      const size = 5 + row * 1.7;
      const points: Point[] = [];
      for (let x = -6 + (row % 2) * 4; x < 168; x += size * 1.22) points.push([x, y + Math.sin(x / 34) * 2]);
      s.line(
        [
          [-10, y + size * 0.72],
          [170, y + size * 0.72],
        ],
        'barbecho-dark',
        size * 0.16,
        0.6,
      );
      treeline(s, points, size, row % 2 ? 'flat-green' : 'flat-leaf');
    }
  },
  olivos(s) {
    sky(s, [124, 30]);
    slope(s, [56, 46, 56, 48, 58], 'flat-ochre');
    slope(s, [72, 66, 60, 68, 64], 'flat-sand');
    for (const [x, y, k] of [
      [42, 50, 1.25],
      [104, 58, 0.9],
      [138, 55, 0.7],
      [76, 58, 0.55],
    ] as const) {
      s.path(
        `M${x} ${n(y + 30 * k)}Q${x - 3 * k} ${n(y + 18 * k)} ${x} ${n(y + 8 * k)}M${x} ${n(y + 18 * k)}L${n(x + 8 * k)} ${n(y + 6 * k)}`,
        'flat-earth',
        4.4 * k,
      );
      s.dots(
        [
          [x - 11 * k, y + 2 * k],
          [x + 11 * k, y + 1 * k],
          [x, y - 6 * k],
        ],
        21 * k,
        'olivar-leaf',
      );
      s.dots(
        [
          [x - 13 * k, y - 1 * k],
          [x + 6 * k, y - 4 * k],
          [x - 3 * k, y - 9 * k],
        ],
        9 * k,
        'olivar-light',
      );
    }
  },
};

/** Los que se ven de frente, en tintas planas. */
const FRONTAL = new Set<FarmDesign>(['colinas', 'sierra', 'llanura', 'vinedo', 'olivos']);

export function farmScene(design: FarmDesign): Layer[] {
  const s = new Sheet();
  DRAW[design](s);
  if (FRONTAL.has(design)) veil(s);
  return s.layers.filter((l) => l.d);
}
