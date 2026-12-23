import { describe, expect, it } from 'vitest';
import { activityQuery, can, cropFamily, memberInput, passwordInput, taskPatch } from './index.js';

describe('cropFamily', () => {
  it.each([
    ['Encina micorrizada', 'trufa'],
    ['Trigo blando', 'cereal'],
    ['Viña', 'vina'],
    ['Almendro', 'almendro'],
    ['Olivo', 'almendro'],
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

describe('cuentas', () => {
  it('normaliza el correo y rechaza funciones inventadas', () => {
    const data = { name: ' Ana ', email: ' ANA@Ejemplo.test ', role: 'worker' };
    expect(memberInput.parse(data)).toEqual({ name: 'Ana', email: 'ana@ejemplo.test', role: 'worker' });
    expect(memberInput.safeParse({ ...data, role: 'admin' }).success).toBe(false);
  });
  it('exige doce caracteres', () =>
    expect(passwordInput.safeParse({ current: 'x', next: 'corta' }).success).toBe(false));
  it('solo el propietario gestiona el equipo', () =>
    expect([can('owner', 'team.manage'), can('manager', 'team.manage')]).toEqual([true, false]));
});
