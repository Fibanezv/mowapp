/** Trazado de un dibujo. Los colores son nombres de `art.css`: `fill: 'roof'` usa `--art-roof`. */
export interface Layer {
  d: string;
  fill?: string;
  stroke?: string;
  /** Grosor del trazo. Con remate redondo, un punto sin longitud es un círculo de ese diámetro. */
  w?: number;
  /** Opacidad. `night` es el velo que apaga el dibujo en modo oscuro. */
  o?: number | 'night';
}

export type Point = [number, number];

export const n = (v: number) => String(Math.round(v * 100) / 100);

const path = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');

/** Quita los puntos que caen casi en línea con sus vecinos. */
function straighten(points: Point[]): Point[] {
  const kept = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, ay] = kept.at(-1)!;
    const [x, y] = points[i]!;
    const [bx, by] = points[i + 1]!;
    const away = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / (Math.hypot(bx - ax, by - ay) || 1);
    if (away > 0.012) kept.push(points[i]!);
  }
  return [...kept, points.at(-1)!];
}

/** Contorno cerrado. */
export const closed = (points: Point[]) => path(points) + 'z';

/** Azar fijo: el mismo sitio da siempre el mismo valor, entre 0 y 1. */
export function chance(i: number, j = 0): number {
  let h = Math.imul(i + 1013, 374761393) ^ Math.imul(j + 7919, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Manchas suaves, entre 0 y 1, para que el suelo y las plantas no sean uniformes. */
export function patches(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const u = ease(x - i);
  const v = ease(y - j);
  const top = chance(i, j) * (1 - u) + chance(i + 1, j) * u;
  const low = chance(i, j + 1) * (1 - u) + chance(i + 1, j + 1) * u;
  return top * (1 - v) + low * v;
}

/** Junta los puntos y tramos del mismo color y grosor en un solo trazado. */
export class Pen {
  readonly layers: Layer[] = [];
  private readonly open = new Map<string, Layer>();

  /** Reserva el sitio de un trazado: lo que se reserva antes queda debajo. */
  layer(key: string, style: Omit<Layer, 'd'>) {
    const layer = { d: '', ...style };
    this.layers.push(layer);
    this.open.set(key, layer);
  }
  dot(key: string, x: number, y: number) {
    this.open.get(key)!.d += `M${n(x)} ${n(y)}h0`;
  }
  line(key: string, points: Point[]) {
    if (points.length > 1) this.open.get(key)!.d += path(straighten(points));
  }
  area(key: string, points: Point[]) {
    this.open.get(key)!.d += closed(points);
  }
  done(): Layer[] {
    return this.layers.filter((l) => l.d);
  }
}
