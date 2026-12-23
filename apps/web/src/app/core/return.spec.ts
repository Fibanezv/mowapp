import { describe, expect, it } from 'vitest';
import { safeReturn } from './return';

describe('volver después de entrar', () => {
  it('acepta rutas propias', () => expect(safeReturn('/labores?kind=riego')).toBe('/labores?kind=riego'));
  it.each(['//otro.test', '/\\otro.test', 'https://otro.test', 'javascript:1', '/entrar', null, ['/a']])(
    'descarta %s',
    (path) => expect(safeReturn(path)).toBe('/'),
  );
});
