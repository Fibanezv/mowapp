import type { Position } from './contracts.js';

/* Medidas de una parcela a partir de sus vértices, sin repetir el primero al final. */

const RADIUS = 6_378_137;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Superficie sobre el terreno, en hectáreas. */
export function ringArea(points: Position[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  points.forEach(([lon, lat], i) => {
    const [nextLon, nextLat] = points[(i + 1) % points.length]!;
    sum += rad(nextLon - lon) * (2 + Math.sin(rad(lat)) + Math.sin(rad(nextLat)));
  });
  return Math.abs((sum * RADIUS * RADIUS) / 2) / 10_000;
}

/** Centro de gravedad de la parcela. */
export function ringCenter(points: Position[]): Position {
  const [ox, oy] = points[0]!;
  let [area, x, y] = [0, 0, 0];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    const cross = (ax - ox) * (by - oy) - (bx - ox) * (ay - oy);
    area += cross;
    x += (ax + bx - 2 * ox) * cross;
    y += (ay + by - 2 * oy) * cross;
  });
  return area ? [ox + x / (3 * area), oy + y / (3 * area)] : [ox, oy];
}

const side = (a: Position, b: Position, c: Position) =>
  Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const crosses = (a: Position, b: Position, c: Position, d: Position) =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Motivo por el que el contorno no vale, o `null` si está bien. */
export function ringProblem(points: Position[]): string | null {
  if (points.length < 3) return 'Marca al menos tres puntos';
  const n = points.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++)
      if ((j + 1) % n !== i && crosses(points[i]!, points[(i + 1) % n]!, points[j]!, points[(j + 1) % n]!))
        return 'Los lados del contorno se cruzan';
  const area = ringArea(points);
  if (area < 0.0001) return 'El contorno es demasiado pequeño';
  if (area > 50_000) return 'El contorno es demasiado grande';
  return null;
}
