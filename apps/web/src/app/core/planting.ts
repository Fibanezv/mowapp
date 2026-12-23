import type { CropFamily } from '@mowapp/shared';

type Point = [number, number];

/** Dibujo de una plantación en planta. Las coordenadas van sin girar; se gira al pintar. */
export interface Planting {
  transform: string;
  /** Hileras continuas: viña, aromáticas y surcos de cereal. */
  rows: string;
  /** Rodadas del tractor en el cereal. */
  tracks: string;
  /** Árboles en dos tamaños de copa. */
  trees: [string, string];
  /** Bancales de la huerta. */
  beds: { x: number; y: number; w: number; h: number }[];
}

/** Separación entre hileras y entre plantas, y margen sin plantar junto a la linde. */
const FRAME: Record<CropFamily, { row: number; step: number; margin: number }> = {
  trufa: { row: 1.55, step: 1.55, margin: 0.95 },
  almendro: { row: 2, step: 1.75, margin: 1.05 },
  vina: { row: 0.85, step: 0, margin: 0.8 },
  lavanda: { row: 0.95, step: 0, margin: 0.7 },
  cereal: { row: 0.6, step: 0, margin: 0.45 },
  otro: { row: 1.9, step: 4.2, margin: 0.6 },
};

/** Tramo interior de la parcela a la altura indicada. */
function span(points: Point[], y: number): Point | null {
  const xs: number[] = [];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  });
  return xs.length < 2 ? null : [Math.min(...xs), Math.max(...xs)];
}

const f = (n: number) => n.toFixed(2);

/**
 * Coloca las plantas dentro del contorno real, en hileras paralelas a su lado más largo.
 * `zoom` agranda la trama para miniaturas, donde el detalle no se distinguiría.
 */
export function planting(corners: Point[], family: CropFamily, angle: number, zoom = 1): Planting {
  // Los bancales ya son grandes: ampliarlos más los dejaría fuera de la parcela.
  const scale = family === 'otro' ? Math.min(zoom, 1.5) : zoom;
  const cx = corners.reduce((s, p) => s + p[0], 0) / corners.length;
  const cy = corners.reduce((s, p) => s + p[1], 0) / corners.length;
  const a = (-angle * Math.PI) / 180;
  const turned = corners.map(([x, y]): Point => {
    const dx = x - cx;
    const dy = y - cy;
    return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
  });
  const frame = FRAME[family];
  const row = frame.row * scale;
  const step = frame.step * scale;
  const margin = frame.margin * Math.sqrt(scale);
  const top = Math.min(...turned.map((p) => p[1]));
  const bottom = Math.max(...turned.map((p) => p[1]));

  /** Tramo que respeta el margen también por arriba y por abajo. */
  const inside = (from: number, to: number): Point | null => {
    const parts = [from - margin, from, to, to + margin].map((y) => span(turned, y));
    if (parts.some((p) => !p)) return null;
    const left = Math.max(...parts.map((p) => p![0])) + margin;
    const right = Math.min(...parts.map((p) => p![1])) - margin;
    return right > left ? [left, right] : null;
  };

  const out: Planting = {
    transform: `rotate(${angle} ${f(cx)} ${f(cy)})`,
    rows: '',
    tracks: '',
    trees: ['', ''],
    beds: [],
  };
  let index = 0;
  if (family === 'otro') {
    for (let y = top + margin; y + row * 0.72 < bottom; y += row) {
      const s = inside(y, y + row * 0.72);
      if (!s) continue;
      const count = Math.max(1, Math.round((s[1] - s[0]) / step));
      const width = (s[1] - s[0]) / count;
      for (let i = 0; i < count; i++)
        out.beds.push({ x: s[0] + i * width, y, w: width - 0.6 * scale, h: row * 0.72 });
    }
    return out;
  }
  for (let y = top + margin; y < bottom; y += row, index++) {
    const s = inside(y, y);
    if (!s) continue;
    if (family === 'trufa' || family === 'almendro') {
      const count = Math.floor((s[1] - s[0]) / step);
      const start = (s[0] + s[1] - count * step) / 2;
      for (let i = 0; i <= count; i++) {
        // Variación fija: algunas copas son menores y falta algún árbol, como en el campo.
        const seed = (index * 73 + i * 151 + index * i * 7) % 97;
        if (seed < 3) continue;
        out.trees[seed < 34 ? 1 : 0] += `M${f(start + i * step)} ${f(y)}h0`;
      }
    } else {
      const line = `M${f(s[0])} ${f(y)}H${f(s[1])}`;
      if (family === 'cereal' && index % 9 === 4) out.tracks += line;
      else out.rows += line;
    }
  }
  return out;
}
