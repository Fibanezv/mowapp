import { describe, expect, it } from 'vitest';
import { REST, SERIES } from './tones';
import { paint, topParts } from './shares';

const bar = (...names: string[]) => ({ parts: names.map((name) => ({ name, value: 1, text: '' })) });

describe('paint', () => {
  it('mantiene el color de lo que se repite y no repite ninguno dentro de una barra', () => {
    const [a, b] = paint([bar('Trufa', 'Miel'), bar('Uva', 'Trufa')]);
    expect(a!.get('Trufa')).toBe(SERIES[0]);
    expect(b!.get('Trufa')).toBe(SERIES[0]);
    expect(a!.get('Miel')).toBe(SERIES[1]);
    expect(b!.get('Uva')).toBe(SERIES[1]);
  });
  it('no gasta colores en lo que no tiene barra', () => {
    expect(paint([bar('Uva'), bar('Trufa', 'Miel')])[1]!.get('Trufa')).toBe(SERIES[0]);
  });
});

describe('topParts', () => {
  const parts = [5, 4, 3, 2].map((value, i) => ({ name: `p${i}`, value, text: '' }));
  it('junta lo que sobra', () => {
    expect(topParts(parts, 2, String).at(-1)).toEqual({ name: 'Lo demás', value: 5, text: '5', fill: REST });
  });
  it('no junta una sola', () => {
    expect(topParts(parts, 3, String)).toHaveLength(4);
  });
});
