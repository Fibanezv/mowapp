import { chance, patches, Pen, type Point } from './layer';

export const area = (points: Point[]) =>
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
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 25) return points;
  const kept = points.filter(([x, y], i) => {
    const [ax, ay] = points[(i + points.length - 1) % points.length]!;
    const [bx, by] = points[(i + 1) % points.length]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length > tolerance;
  });
  return kept.length > 3 ? kept : points;
}

export interface Ground {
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

export function ground(corners: Point[], angle: number, s: number, seed: number): Ground {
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
export function mottle({ pen, rows, s, seed }: Ground, tones: [low: string, high: string], opacity = 0.34) {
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
export function verge(pen: Pen, corners: Point[], s: number) {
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
export function trees(pen: Pen, name: string, r: number, sizes: number[] = [1, 0.78]) {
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
export function hedge(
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
