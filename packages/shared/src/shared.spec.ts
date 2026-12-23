import { describe, expect, it } from 'vitest';
import { activityQuery, cropFamily, taskPatch } from './index.js';

describe('cropFamily', () => {
  it.each([
    ['Encina micorrizada', 'trufa'],
    ['Trigo blando', 'cereal'],
    ['Viña', 'vina'],
    ['Almendro', 'almendro'],
    ['LAVANDÍN', 'lavanda'],
    ['Tomate', 'otro'],
    [null, 'otro'],
  ])('%s → %s', (name, family) => expect(cropFamily(name)).toBe(family));
});

describe('contratos', () => {
  it('aplica valores por defecto y convierte números', () => {
    expect(activityQuery.parse({ page: '3' })).toMatchObject({ page: 3, pageSize: 12, sort: '-date' });
  });
  it('rechaza páginas y tamaños fuera de rango', () => {
    expect(activityQuery.safeParse({ page: '0' }).success).toBe(false);
    expect(activityQuery.safeParse({ pageSize: '5000' }).success).toBe(false);
  });
  it('rechaza estados desconocidos', () => expect(taskPatch.safeParse({ status: 'x' }).success).toBe(false));
});
