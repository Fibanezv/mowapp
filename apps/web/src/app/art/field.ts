import type { CropFamily } from '@mowapp/shared';
import { chance, closed, type Layer, patches, Pen, type Point } from './layer';

const area = (points: Point[]) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length]!;
      return sum + x * ny - nx * y;
    }, 0) / 2,
  );

/** Distancia a la linde: positiva dentro de la parcela y negativa fuera. */
function depth(points: Point[], x: number, y: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i]!;
    const [bx, by] = points[j]!;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? best : -best;
}

/** Quita vértices casi alineados: un contorno de cientos de puntos no cambia el dibujo. */
function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 25) return points;
  const kept = points.filter(([x, y], i) => {
    const [ax, ay] = points[(i + points.length - 1) % points.length]!;
    const [bx, by] = points[(i + 1) % points.length]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length > tolerance;
  });
  return kept.length > 3 ? kept : points;
}

interface Ground {
  pen: Pen;
  /** Escala de las plantas. */
  s: number;
  /** Cambia las manchas del suelo de un cultivo a otro. */
  seed: number;
  /** Recorre las hileras y devuelve sus tramos dentro de la parcela. */
  rows(gap: number, margin: number, use: (points: Point[], row: number) => void): void;
  /** Recorre los puntos de una hilera a paso fijo; `slip` los desplaza a lo largo. */
  plants(
    gap: number,
    step: number,
    margin: number,
    use: (x: number, y: number, a: number, b: number) => void,
    slip?: number,
  ): void;
  /** Rectángulos paralelos a las hileras, enteros dentro de la parcela. */
  strips(
    height: number,
    gap: number,
    margin: number,
    use: (x: number, y: number, length: number, i: number) => void,
  ): void;
  /** Pasa del plano de las hileras al plano real. */
  at(x: number, y: number): Point;
  inset(distance: number): Point[] | null;
}

function ground(corners: Point[], angle: number, s: number, seed: number): Ground {
  const cx = corners.reduce((t, p) => t + p[0], 0) / corners.length;
  const cy = corners.reduce((t, p) => t + p[1], 0) / corners.length;
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);
  const at = (x: number, y: number): Point => [cx + x * cos - y * sin, cy + x * sin + y * cos];
  const turned = corners.map(([x, y]): Point => {
    const dx = x - cx;
    const dy = y - cy;
    return [dx * cos + dy * sin, -dx * sin + dy * cos];
  });
  const left = Math.min(...turned.map((p) => p[0]));
  const right = Math.max(...turned.map((p) => p[0]));
  const top = Math.min(...turned.map((p) => p[1]));
  const low = Math.max(...turned.map((p) => p[1]));
  const width = right - left;
  // Las hileras se curvan muy poco, todas a la vez, como al seguir el terreno.
  const bend = (x: number) => Math.sin(((x - left) / width) * Math.PI) * Math.min(width * 0.018, 0.5 * s);

  /** Primera hilera y cuántas hay. No depende del margen, para que suelo y plantas coincidan. */
  const grid = (gap: number): [number, number] => {
    const half = Math.ceil((low - top) / 2 / gap);
    return [(top + low) / 2 - half * gap, half * 2 + 1];
  };

  const rows: Ground['rows'] = (gap, margin, use) => {
    const step = Math.max(width / 40, 0.6 * s);
    const [start, count] = grid(gap);
    for (let i = 0; i < count; i++) {
      const y = start + i * gap;
      let run: Point[] = [];
      let before = -1;
      for (let x = left - step; x <= right + step; x += step) {
        const py = y + bend(x);
        const d = depth(turned, x, py) - margin;
        if (d >= 0 !== before >= 0 && x > left - step) {
          const t = x - (step * d) / (d - before);
          run.push(at(t, y + bend(t)));
        }
        if (d >= 0) run.push(at(x, py));
        else if (run.length) {
          use(run, i);
          run = [];
        }
        before = d;
      }
    }
  };
  const plants: Ground['plants'] = (gap, step, margin, use, slip = 0) => {
    const [start, count] = grid(gap);
    const along = Math.floor((width - margin * 2) / step);
    const from = (left + right - along * step) / 2;
    for (let i = 0; i < count; i++)
      for (let j = -1; j <= along + 1; j++) {
        const x = from + (j + (i % 2 ? slip : 0)) * step;
        const y = start + i * gap + bend(x);
        if (depth(turned, x, y) >= margin) use(...at(x, y), i, j);
      }
  };
  const strips: Ground['strips'] = (height, gap, margin, use) => {
    const count = Math.max(1, Math.floor((low - top - margin * 2 + gap) / (height + gap)));
    const start = (top + low - count * height - (count - 1) * gap) / 2;
    const step = width / 60;
    for (let i = 0; i < count; i++) {
      const y = start + i * (height + gap);
      let from: number | null = null;
      for (let x = left; x <= right + step; x += step) {
        const ok = [y, y + height / 2, y + height].every((v) => depth(turned, x, v) >= margin);
        if (ok) from ??= x;
        else if (from !== null) {
          if (x - step - from > height) use(from, y, x - step - from, i);
          from = null;
        }
      }
    }
  };
  const inset: Ground['inset'] = (distance) => {
    if (corners.length > 14) return null;
    const turn = Math.sign(
      corners.reduce((t, [x, y], i) => {
        const [nx, ny] = corners[(i + 1) % corners.length]!;
        return t + x * ny - nx * y;
      }, 0),
    );
    const out = corners.map(([x, y], i): Point => {
      const [ax, ay] = corners[(i + corners.length - 1) % corners.length]!;
      const [bx, by] = corners[(i + 1) % corners.length]!;
      const p = Math.hypot(x - ax, y - ay) || 1;
      const q = Math.hypot(bx - x, by - y) || 1;
      const n1: Point = [(-(y - ay) / p) * turn, ((x - ax) / p) * turn];
      const n2: Point = [(-(by - y) / q) * turn, ((bx - x) / q) * turn];
      const k = distance / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
      return [x + (n1[0] + n2[0]) * k, y + (n1[1] + n2[1]) * k];
    });
    return out.every(([x, y]) => depth(corners, x, y) > distance * 0.6) ? out : null;
  };
  return { pen: new Pen(), s, seed, rows, plants, strips, at, inset };
}

/** Cambios de tono del terreno, muy graduales y alargados en la dirección de trabajo. */
function mottle({ pen, rows, s, seed }: Ground, tones: [low: string, high: string], opacity = 0.34) {
  const gap = 0.55 * s;
  const steps = [0.42, 0.31, 0.2];
  steps.forEach((_, k) => {
    pen.layer(`low${k}`, { stroke: tones[0], w: gap * 1.5, o: opacity });
    pen.layer(`high${k}`, { stroke: tones[1], w: gap * 1.5, o: opacity });
  });
  rows(gap, gap * 0.6, (points, i) => {
    const values = points.map(([x, y], j) => {
      const wide = patches(x / (5.2 * s) + seed, y / (3.6 * s) + 40);
      const fine = patches(x / (1.7 * s) + seed, y / (1.2 * s) + 90);
      return wide * 0.7 + fine * 0.3 + (chance(i, 3) - 0.5) * 0.09 + (chance(i, j + 60) - 0.5) * 0.07;
    });
    steps.forEach((limit, k) => {
      for (const [key, on] of [
        [`low${k}`, (v: number) => v < limit],
        [`high${k}`, (v: number) => 1 - v < limit],
      ] as const) {
        let run: Point[] = [];
        points.forEach((p, j) => {
          if (on(values[j]!)) run.push(p);
          else {
            pen.line(key, run);
            run = [];
          }
        });
        pen.line(key, run);
      }
    });
  });
}

/** Ribazo: hierba y matas sueltas siguiendo la linde, a los dos lados. */
function verge(pen: Pen, corners: Point[], s: number) {
  pen.layer('vshade', { stroke: 'shade', w: 0.5 * s, o: 0.25 });
  pen.layer('grass', { stroke: 'verge', w: 0.34 * s });
  pen.layer('weeds', { stroke: 'verge-dark', w: 0.26 * s });
  pen.layer('bush', { stroke: 'verge-dark', w: 0.5 * s });
  pen.layer('sprig', { stroke: 'verge', w: 0.2 * s });
  let index = 0;
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(bx - ax, by - ay);
    const count = Math.round(length / (0.3 * s));
    for (let k = 0; k < count; k++, index++) {
      const t = (k + chance(index, 1)) / count;
      const off = (chance(index, 2) - 0.5) * 0.34 * s;
      const x = ax + (bx - ax) * t - ((by - ay) / length) * off;
      const y = ay + (by - ay) * t + ((bx - ax) / length) * off;
      const luck = chance(index, 3);
      const thick = patches(x / (2.6 * s) + 11, y / (2.6 * s) + 11);
      if (luck > 0.5) pen.dot('grass', x, y);
      else if (luck > 0.2) pen.dot('weeds', x, y);
      if (thick > 0.62 && luck < 0.3) {
        pen.dot('vshade', x + 0.13 * s, y + 0.17 * s);
        pen.dot('bush', x, y);
        pen.dot('sprig', x - 0.08 * s, y - 0.1 * s);
      }
    }
  });
}

/** Copas irregulares: varios lóbulos, luz por arriba a la izquierda y sombra al lado contrario. */
function trees(pen: Pen, name: string, r: number, sizes: number[] = [1, 0.78]) {
  sizes.forEach((k, i) => pen.layer(`shade${i}`, { stroke: 'shade', w: r * k * 1.75, o: 0.3 }));
  sizes.forEach((k, i) => {
    pen.layer(`leaf${i}`, { stroke: `${name}-leaf`, w: r * k * 1.3 });
    pen.layer(`light${i}`, { stroke: `${name}-light`, w: r * k * 0.78, o: 0.75 });
    pen.layer(`glow${i}`, { stroke: `${name}-light`, w: r * k * 0.34 });
  });
  return (x: number, y: number, size: number, seed: number) => {
    const k = r * sizes[size]!;
    const turn = seed * 6.28;
    pen.dot(`shade${size}`, x + r * 0.34, y + r * 0.42);
    for (let l = 0; l < 4; l++) {
      const a = turn + l * 1.57;
      const reach = k * (0.26 + chance(Math.round(seed * 999), l) * 0.2);
      pen.dot(`leaf${size}`, x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    }
    pen.dot(`light${size}`, x - k * 0.2, y - k * 0.24);
    pen.dot(`glow${size}`, x - k * 0.5 * Math.cos(turn) ** 2, y - k * 0.46);
    pen.dot(`glow${size}`, x + k * 0.12, y - k * 0.36 * Math.sin(turn) ** 2);
  };
}

/** Seto continuo de plantas: tramos cortos y desiguales sobre la línea de la hilera. */
function hedge(
  g: Ground,
  name: string,
  gap: number,
  step: number,
  thick: number,
  margin: number,
  missing = 0.03,
) {
  const { pen, s } = g;
  pen.layer('shade', { stroke: 'shade', w: thick * s, o: 0.26 });
  pen.layer('leaf', { stroke: `${name}-leaf`, w: thick * s });
  pen.layer('light', { stroke: `${name}-light`, w: thick * 0.45 * s, o: 0.8 });
  g.plants(gap * s, step * s, margin * s, (x, y, a, b) => {
    const luck = chance(a, b);
    if (luck < missing) return;
    const dx = (chance(b, a) - 0.5) * step * 0.5 * s;
    const dy = (luck - 0.5) * thick * 0.28 * s;
    pen.dot('shade', x + dx + 0.12 * s, y + dy + 0.17 * s);
    pen.dot('leaf', x + dx, y + dy);
    if (luck > 0.3) pen.dot('light', x + dx - thick * 0.14 * s, y + dy - thick * 0.16 * s);
  });
}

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
const ZOOM_LIMIT: Partial<Record<CropFamily, number>> = {
  olivar: 2.2,
  huerta: 1.9,
  invernadero: 1.7,
  monte: 2.2,
};

/**
 * Dibuja la parcela dentro de su contorno real, con las hileras en la dirección indicada.
 * `zoom` agranda las plantas para las miniaturas, donde el detalle no se distinguiría.
 */
export function field(corners: Point[], cover: CropFamily | null, angle: number, zoom = 1): Layer[] {
  const size = Math.sqrt(area(corners));
  // Las parcelas muy pequeñas llevan plantas menores; las enormes, mayores, para no pintar miles.
  const s =
    Math.min(zoom, cover ? (ZOOM_LIMIT[cover] ?? 3) : 3) * Math.max(0.4, Math.min(1, size / 11), size / 34);
  const plain = simplify(corners, 0.05 * s);
  const g = ground(plain, angle, s, 40 + (cover ?? '').length * 7.3 + (cover?.charCodeAt(0) ?? 0));
  if (cover) DRAW[cover](g);
  else mottle(g, ['bare-dark', 'bare-pale']);
  verge(g.pen, plain, Math.min(1.3, s));
  const outline = closed(corners);
  const edge = 0.24 * Math.min(1.3, s);
  return [
    {
      d: outline,
      fill: cover && cover !== 'otro' ? `${cover}-ground` : 'bare-ground',
      stroke: 'verge',
      w: edge,
    },
    ...g.pen.done(),
    { d: outline, fill: 'night', stroke: 'night', w: edge * 2.4, o: 'night' },
  ];
}
