import type { CropFamily, LandDesign } from '@mowapp/shared';
import { COVERS, FLOORS } from './covers';
import { area, ground, type Ground, hedge, mottle, simplify, trees, verge } from './ground';
import { chance, closed, type Layer, patches, type Point } from './layer';

const DRAW: Record<CropFamily, (g: Ground) => void> = {
  encinar(g) {
    const { pen, s } = g;
    mottle(g, ['encinar-herb', 'encinar-pale']);
    // El quemado: corro sin hierba alrededor de la encina que da trufa.
    pen.layer('burn', { stroke: 'encinar-pale', w: 1.42 * s, o: 0.75 });
    const tree = trees(pen, 'encinar', 0.52 * s);
    g.plants(1.75 * s, 1.75 * s, 1 * s, (x, y, a, b) => {
      const luck = chance(a, b);
      if (luck < 0.03) return;
      const px = x + (chance(b, a) - 0.5) * 0.16 * s;
      if (luck > 0.3) pen.dot('burn', px, y);
      tree(px, y, luck < 0.3 ? 1 : 0, luck);
    });
  },
  olivar(g) {
    const { pen, s } = g;
    mottle(g, ['olivar-dark', 'olivar-pale']);
    const tree = trees(pen, 'olivar', 0.78 * s, [1, 0.8]);
    g.plants(2.35 * s, 2.35 * s, 1.15 * s, (x, y, a, b) => {
      const luck = chance(a, b + 5);
      if (luck > 0.025)
        tree(x + (luck - 0.5) * 0.22 * s, y + (chance(b, a) - 0.5) * 0.22 * s, luck < 0.3 ? 1 : 0, luck);
    });
  },
  almendro(g) {
    const { pen, s } = g;
    mottle(g, ['almendro-dark', 'almendro-pale']);
    pen.layer('till', { stroke: 'almendro-dark', w: 0.09 * s, o: 0.7 });
    g.rows(0.5 * s, 0.55 * s, (p, i) => i % 4 !== 0 && pen.line('till', p));
    const tree = trees(pen, 'almendro', 0.64 * s);
    g.plants(2 * s, 1.62 * s, 1 * s, (x, y, a, b) => {
      const luck = chance(a + 9, b);
      if (luck > 0.03) tree(x + (luck - 0.5) * 0.18 * s, y, luck < 0.32 ? 1 : 0, luck);
    });
  },
  frutales(g) {
    const { pen, s } = g;
    mottle(g, ['frutales-grass-dark', 'frutales-grass-pale']);
    pen.layer('strip', { stroke: 'frutales-soil', w: 0.95 * s });
    g.rows(1.75 * s, 0.75 * s, (p) => pen.line('strip', p));
    hedge(g, 'frutales', 1.75, 0.52, 0.72, 0.95, 0.04);
  },
  vina(g) {
    const { pen, s } = g;
    mottle(g, ['vina-dark', 'vina-pale']);
    pen.layer('till', { stroke: 'vina-dark', w: 0.1 * s, o: 0.55 });
    g.rows(0.95 * s, 0.6 * s, (p) =>
      pen.line(
        'till',
        p.map(([x, y]) => [x, y + 0.47 * s]),
      ),
    );
    hedge(g, 'vina', 0.95, 0.4, 0.36, 0.95, 0.06);
  },
  lavanda(g) {
    mottle(g, ['lavanda-dark', 'lavanda-pale']);
    g.pen.layer('base', { stroke: 'lavanda-stem', w: 0.5 * g.s });
    g.rows(1.02 * g.s, 0.85 * g.s, (p) => g.pen.line('base', p));
    hedge(g, 'lavanda', 1.02, 0.42, 0.54, 0.9, 0.05);
  },
  cereal(g) {
    const { pen, s } = g;
    mottle(g, ['cereal-dark', 'cereal-pale']);
    pen.layer('drill', { stroke: 'cereal-dark', w: 0.07 * s, o: 0.7 });
    pen.layer('track', { stroke: 'cereal-track', w: 0.13 * s, o: 0.85 });
    g.rows(0.42 * s, 0.4 * s, (p) => pen.line('drill', p));
    // Rodadas de los tratamientos, con la vuelta por la cabecera.
    const around = g.inset(1.25 * s);
    g.rows(4.4 * s, (around ? 1.25 : 0.5) * s, (p) => {
      for (const side of [-0.24, 0.24])
        pen.line(
          'track',
          p.map(([x, y]) => [x, y + side * s]),
        );
    });
    for (const side of [1.01, 1.49]) {
      const ring = around && g.inset(side * s);
      if (ring) pen.area('track', ring);
    }
  },
  maiz(g) {
    const { pen, s } = g;
    mottle(g, ['maiz-dark', 'maiz-pale']);
    pen.layer('gap', { stroke: 'maiz-soil', w: 0.15 * s, o: 0.8 });
    pen.layer('leaf', { stroke: 'maiz-leaf', w: 0.17 * s });
    pen.layer('tassel', { stroke: 'maiz-tassel', w: 0.13 * s, o: 0.9 });
    g.rows(0.62 * s, 0.55 * s, (p) =>
      pen.line(
        'gap',
        p.map(([x, y]) => [x, y + 0.31 * s]),
      ),
    );
    g.plants(0.62 * s, 0.5 * s, 0.6 * s, (x, y, a, b) => {
      const tilt = (chance(a, b) - 0.5) * 0.5 * s;
      pen.line('leaf', [
        [x - 0.17 * s, y - tilt * 0.5],
        [x + 0.17 * s, y + tilt * 0.5],
      ]);
      if (chance(b, a) > 0.45) pen.dot('tassel', x, y - 0.04 * s);
    });
  },
  girasol(g) {
    const { pen, s } = g;
    mottle(g, ['girasol-dark', 'girasol-pale']);
    pen.layer('leaf', { stroke: 'girasol-leaf', w: 0.5 * s });
    pen.layer('head', { stroke: 'girasol-head', w: 0.36 * s });
    pen.layer('seed', { stroke: 'girasol-seed', w: 0.17 * s });
    g.plants(0.98 * s, 0.62 * s, 0.75 * s, (x, y, a, b) => {
      const luck = chance(a, b);
      if (luck < 0.05) return;
      const px = x + (chance(b, a) - 0.5) * 0.2 * s;
      const py = y + (luck - 0.5) * 0.2 * s;
      pen.dot('leaf', px + 0.08 * s, py + 0.1 * s);
      if (luck < 0.16) return;
      pen.dot('head', px, py);
      pen.dot('seed', px, py);
    });
  },
  patata(g) {
    const { pen, s } = g;
    mottle(g, ['patata-dark', 'patata-pale']);
    pen.layer('furrow', { stroke: 'patata-dark', w: 0.22 * s });
    g.rows(1.06 * s, 0.6 * s, (p) =>
      pen.line(
        'furrow',
        p.map(([x, y]) => [x, y + 0.53 * s]),
      ),
    );
    hedge(g, 'patata', 1.06, 0.46, 0.5, 0.8, 0.13);
  },
  huerta(g) {
    const { pen, s } = g;
    const height = 1.35 * s;
    pen.layer('bed', { fill: 'huerta-bed' });
    pen.layer('cover', { fill: 'huerta-cover' });
    pen.layer('shade', { stroke: 'shade', w: 0.42 * s, o: 0.25 });
    pen.layer('line', { stroke: 'huerta-dark', w: 0.08 * s, o: 0.8 });
    pen.layer('leek', { stroke: 'huerta-blue', w: 0.15 * s });
    pen.layer('tomato', { stroke: 'huerta-deep', w: 0.46 * s });
    pen.layer('tomato2', { stroke: 'huerta-leaf', w: 0.2 * s });
    pen.layer('salad', { stroke: 'huerta-leaf', w: 0.4 * s });
    pen.layer('heart', { stroke: 'huerta-light', w: 0.2 * s });
    let index = 0;
    g.strips(height, 0.42 * s, 0.6 * s, (x0, y0, length) => {
      const count = Math.max(1, Math.round(length / (6 * s)));
      const width = length / count;
      for (let i = 0; i < count; i++, index++) {
        const x = x0 + i * width;
        const w = width - (i < count - 1 ? 0.4 * s : 0);
        const kind = (index * 3 + Math.floor(index / 5)) % 7;
        const box = [g.at(x, y0), g.at(x + w, y0), g.at(x + w, y0 + height), g.at(x, y0 + height)];
        pen.area(kind === 4 ? 'cover' : 'bed', box);
        const plants = (rows: number, step: number, use: (p: Point, k: number) => void) => {
          for (let r = 0; r < rows; r++) {
            const inner = Math.floor((w - 0.5 * s) / (step * s));
            for (let k = 0; k <= inner; k++)
              if (chance(index * 31 + r, k) > 0.06)
                use(g.at(x + (w - inner * step * s) / 2 + k * step * s, y0 + (height * (r + 0.5)) / rows), k);
          }
        };
        if (kind === 0 || kind === 3)
          plants(2, 0.55, (p) => {
            pen.dot('salad', ...p);
            pen.dot('heart', p[0] - 0.04 * s, p[1] - 0.05 * s);
          });
        else if (kind === 1 || kind === 5)
          plants(2, 0.42, (p, k) => {
            pen.dot('shade', p[0] + 0.1 * s, p[1] + 0.14 * s);
            pen.dot('tomato', ...p);
            if (k % 3) pen.dot('tomato2', p[0] - 0.07 * s, p[1] - 0.08 * s);
          });
        else if (kind === 2)
          plants(4, 0.3, (p) =>
            pen.line('leek', [
              [p[0] - 0.06 * s, p[1] - 0.05 * s],
              [p[0] + 0.05 * s, p[1] + 0.05 * s],
            ]),
          );
        else
          for (let r = 1; r < 4; r++)
            pen.line('line', [
              g.at(x + 0.15 * s, y0 + (height * r) / 4),
              g.at(x + w - 0.15 * s, y0 + (height * r) / 4),
            ]);
      }
    });
  },
  invernadero(g) {
    const { pen, s } = g;
    const height = 2.1 * s;
    pen.layer('shade', { fill: 'shade', o: 0.28 });
    pen.layer('roof', { fill: 'invernadero-roof' });
    pen.layer('side', { fill: 'invernadero-side' });
    pen.layer('rib', { stroke: 'invernadero-rib', w: 0.07 * s });
    pen.layer('ridge', { stroke: 'invernadero-ridge', w: 0.16 * s });
    g.strips(height, 0.5 * s, 0.75 * s, (x, y, length) => {
      const box = (a: number, b: number) => [
        g.at(x, a),
        g.at(x + length, a),
        g.at(x + length, b),
        g.at(x, b),
      ];
      const drop = ([px, py]: Point): Point => [px + 0.3 * s, py + 0.36 * s];
      pen.area('shade', box(y, y + height).map(drop));
      pen.area('roof', box(y, y + height));
      pen.area('side', box(y + height * 0.56, y + height));
      const ribs = Math.max(2, Math.round(length / (1.5 * s)));
      for (let i = 0; i <= ribs; i++)
        pen.line('rib', [g.at(x + (i * length) / ribs, y), g.at(x + (i * length) / ribs, y + height)]);
      pen.line('ridge', [g.at(x, y + height * 0.5), g.at(x + length, y + height * 0.5)]);
    });
  },
  pradera(g) {
    const { pen, s } = g;
    pen.layer('swath', { stroke: 'pradera-pale', w: 1.3 * s, o: 0.4 });
    g.rows(1.3 * s, 0.7 * s, (p, i) => i % 2 && pen.line('swath', p));
    mottle(g, ['pradera-dark', 'pradera-pale']);
    pen.layer('tuft', { stroke: 'pradera-dark', w: 0.16 * s });
    g.plants(0.8 * s, 0.9 * s, 0.4 * s, (x, y, a, b) => {
      if (chance(a, b) > 0.72)
        pen.dot('tuft', x + (chance(b, a) - 0.5) * s, y + (chance(a, b + 3) - 0.5) * 0.8 * s);
    });
  },
  barbecho(g) {
    const { pen, s } = g;
    mottle(g, ['barbecho-dark', 'barbecho-pale']);
    pen.layer('furrow', { stroke: 'barbecho-dark', w: 0.13 * s, o: 0.9 });
    pen.layer('crest', { stroke: 'barbecho-pale', w: 0.09 * s, o: 0.9 });
    pen.layer('weed', { stroke: 'barbecho-weed', w: 0.24 * s, o: 0.85 });
    g.rows(0.5 * s, 0.5 * s, (p) => {
      pen.line('furrow', p);
      pen.line(
        'crest',
        p.map(([x, y]) => [x, y + 0.2 * s]),
      );
    });
    g.plants(0.9 * s, 0.9 * s, 0.4 * s, (x, y, a, b) => {
      if (chance(a, b) > 0.9 || patches(x / (3 * s), y / (3 * s)) > 0.82)
        pen.dot('weed', x + (chance(b, a) - 0.5) * 0.8 * s, y + (chance(a, b + 3) - 0.5) * 0.7 * s);
    });
  },
  monte(g) {
    const { pen, s } = g;
    mottle(g, ['monte-dark', 'monte-pale']);
    const tree = trees(pen, 'monte', 0.72 * s, [1, 0.7, 0.45]);
    g.plants(1.25 * s, 1.25 * s, 0.75 * s, (x, y, a, b) => {
      const luck = chance(a, b);
      if (luck < 0.3) return;
      const px = x + (chance(b, a) - 0.5) * 0.9 * s;
      const py = y + (chance(a, b + 3) - 0.5) * 0.9 * s;
      tree(px, py, luck > 0.72 ? 0 : luck > 0.5 ? 1 : 2, luck);
    });
  },
  otro(g) {
    mottle(g, ['bare-dark', 'bare-pale']);
    g.pen.layer('row', { stroke: 'bare-dark', w: 0.12 * g.s, o: 0.8 });
    g.rows(1.2 * g.s, 0.6 * g.s, (p) =>
      g.pen.line(
        'row',
        p.map(([x, y]) => [x, y + 0.6 * g.s]),
      ),
    );
    hedge(g, 'otro', 1.2, 0.5, 0.42, 0.85, 0.08);
  },
};

/** Lo que ya es grande no se amplía tanto: en la miniatura no quedaría sitio para nada. */
const ZOOM_LIMIT: Partial<Record<LandDesign, number>> = {
  olivar: 2.2,
  huerta: 1.9,
  invernadero: 1.7,
  monte: 2.2,
  dehesa: 2.2,
  terrazas: 1.9,
  arrozal: 1.9,
  citricos: 2.4,
  colmenas: 1.7,
};

/** Tierra sin sembrar: matas sueltas y algún canto, para que no parezca un hueco sin dibujar. */
function bare(g: Ground) {
  const { pen, s } = g;
  mottle(g, ['bare-dark', 'bare-pale']);
  pen.layer('rake', { stroke: 'bare-dark', w: 0.09 * s, o: 0.75 });
  pen.layer('stone', { stroke: 'bare-pale', w: 0.2 * s });
  pen.layer('tuft', { stroke: 'verge', w: 0.34 * s });
  pen.layer('sprig', { stroke: 'verge-dark', w: 0.18 * s });
  g.rows(0.85 * s, 0.6 * s, (p) => pen.line('rake', p));
  g.plants(0.95 * s, 0.95 * s, 0.5 * s, (x, y, a, b) => {
    const luck = chance(a, b);
    const px = x + (chance(b, a) - 0.5) * 0.9 * s;
    const py = y + (chance(a, b + 3) - 0.5) * 0.8 * s;
    if (luck > 0.7) pen.dot('tuft', px, py);
    if (luck > 0.7) pen.dot('sprig', px + 0.05 * s, py + 0.05 * s);
    else if (luck < 0.12) pen.dot('stone', px, py);
  });
}

/**
 * Dibuja la parcela dentro de su contorno real, con las hileras en la dirección indicada.
 * `zoom` agranda las plantas para las miniaturas, donde el detalle no se distinguiría.
 */
export function field(corners: Point[], cover: LandDesign | null, angle: number, zoom = 1): Layer[] {
  const size = Math.sqrt(area(corners));
  // Las parcelas muy pequeñas llevan plantas menores; las enormes, mayores, para no pintar miles.
  const s =
    Math.min(zoom, cover ? (ZOOM_LIMIT[cover] ?? 3) : 3) * Math.max(0.4, Math.min(1, size / 11), size / 34);
  const plain = simplify(corners, 0.05 * s);
  const g = ground(plain, angle, s, 40 + (cover ?? '').length * 7.3 + (cover?.charCodeAt(0) ?? 0));
  if (!cover) bare(g);
  else if (cover in COVERS) COVERS[cover as keyof typeof COVERS](g);
  else DRAW[cover as CropFamily](g);
  verge(g.pen, plain, Math.min(1.3, s));
  const outline = closed(corners);
  const edge = 0.24 * Math.min(1.3, s);
  return [
    {
      d: outline,
      fill: cover && cover !== 'otro' ? (FLOORS[cover] ?? `${cover}-ground`) : 'bare-ground',
      stroke: 'verge',
      w: edge,
    },
    ...g.pen.done(),
    { d: outline, fill: 'night', stroke: 'night', w: edge * 2.4, o: 'night' },
  ];
}
