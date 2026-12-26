import { describe, expect, it } from 'vitest';
import { goodsOf, share, sums } from './parts';

const rows = [
  { itemId: 'a', name: 'Trigo', unit: 'kg', cents: 100 },
  { itemId: 'b', name: 'Miel', unit: 'l', cents: 300 },
  { itemId: 'a', name: 'Trigo', unit: 'kg', cents: 50 },
  { itemId: null, name: 'Reparto', unit: null, cents: 900 },
];

describe('partes', () => {
  const parts = sums(
    rows,
    (r) => r.name,
    (r) => r.cents,
  );
  it('suma por nombre, de mayor a menor', () => {
    expect(parts.map((p) => [p.name, p.value])).toEqual([
      ['Reparto', 900],
      ['Miel', 300],
      ['Trigo', 150],
    ]);
  });
  it('junta lo que no cabe', () => {
    expect(share(parts, String, { top: 1 })).toEqual([
      { name: 'Reparto', text: '900' },
      { name: 'Los demás', text: '450' },
    ]);
  });
  it('dibuja los artículos con más importe, no los conceptos sueltos', () => {
    expect(goodsOf(rows, [], 'cosecha').map((g) => g.name)).toEqual(['Miel', 'Trigo']);
  });
});
