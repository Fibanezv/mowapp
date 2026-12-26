import { readFileSync } from 'node:fs';
import { CROP_FAMILIES } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { field } from './field';
import type { Layer, Point } from './layer';
import { type Good, goods, GOODS, goodsKind } from './goods';
import { farmland, scene, SCENES } from './scenes';

const square: Point[] = [
  [0, 0],
  [30, 0],
  [30, 20],
  [0, 20],
];
const all = [...CROP_FAMILIES, null];
const stored = (category: Good['category'], unit: string, crop: string | null = null): Good => ({
  name: 'Prueba',
  category,
  unit,
  crop,
});
const size = (layers: Layer[]) => layers.reduce((sum, l) => sum + l.d.length, 0);

describe('dibujo de parcelas', () => {
  it('planta los árboles dentro de la parcela, con margen', () => {
    const leaves = field(square, 'encinar', 0).filter((l) => l.stroke === 'encinar-leaf');
    const points = leaves.flatMap((l) => [...l.d.matchAll(/M([\d.-]+) ([\d.-]+)h0/g)]);
    expect(points.length).toBeGreaterThan(400);
    for (const [, x, y] of points) {
      expect(Number(x)).toBeGreaterThan(0.5);
      expect(Number(x)).toBeLessThan(29.5);
      expect(Number(y)).toBeGreaterThan(0.5);
      expect(Number(y)).toBeLessThan(19.5);
    }
  });
  it('cada familia tiene su dibujo', () =>
    expect(new Set(all.map((f) => JSON.stringify(field(square, f, 0)))).size).toBe(all.length));
  it('admite parcelas mínimas, cóncavas y enormes sin dibujar de más', () => {
    const shapes: Point[][] = [
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      [
        [0, 0],
        [30, 0],
        [30, 30],
        [15, 5],
        [0, 30],
      ],
      square.map(([x, y]): Point => [x * 10, y * 10]),
    ];
    for (const corners of shapes)
      for (const family of all) {
        const layers = field(corners, family, 20);
        expect(layers.map((l) => l.d).join('')).not.toMatch(/NaN|Infinity/);
        expect(size(layers)).toBeLessThan(200_000);
      }
  });
  it('cada artículo del almacén se dibuja según lo que es', () => {
    const kinds = [
      stored('cosecha', 'kg'),
      stored('insumo', 't'),
      stored('insumo', 'L'),
      stored('insumo', 'rollos'),
      stored('material', 'uds'),
    ].map(goodsKind);
    expect(kinds).toEqual([...GOODS]);
    expect(goodsKind(stored('cosecha', 'l'))).toBe('drums');
  });
  it('todos los colores existen en art.css', () => {
    const css = readFileSync('src/art.css', 'utf8');
    const layers = [
      ...all.flatMap((f) => field(square, f, 0)),
      ...SCENES.flatMap((name) => scene(name)),
      ...farmland(),
      ...[
        stored('material', 'uds'),
        stored('insumo', 'l'),
        stored('insumo', 'kg'),
        stored('insumo', 'uds'),
        ...[
          'trufa',
          'oliva',
          'almendra',
          'manzana',
          'uva',
          'lavanda',
          'trigo',
          'maíz',
          'girasol',
          'patata',
          'heno',
          'tomate',
        ].map((c) => stored('cosecha', 'kg', c)),
      ].flatMap(goods),
    ];
    for (const tone of new Set(layers.flatMap((l) => [l.fill, l.stroke])))
      if (tone) expect(css).toContain(`--art-${tone}:`);
  });
});
