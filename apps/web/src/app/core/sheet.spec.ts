import { describe, expect, it } from 'vitest';
import { toSheet } from './sheet';

describe('toSheet', () => {
  it('separa con punto y coma y escribe los decimales con coma', () => {
    expect(toSheet(['Artículo', 'Total'], [['Trufa', 12.5]])).toBe('\uFEFFArtículo;Total\r\nTrufa;12,5');
  });
  it('protege comillas, saltos y fórmulas', () => {
    expect(toSheet(['a'], [['uno "dos"; tres'], ['=1+1'], [-3], [null]])).toBe(
      '\uFEFFa\r\n"uno ""dos""; tres"\r\n\'=1+1\r\n-3\r\n',
    );
  });
});
