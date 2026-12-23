import { describe, expect, it } from 'vitest';
import { activityInput, isLow, itemInput, movementInput } from './index.js';

const id = () => crypto.randomUUID();
const activity = {
  kind: 'insumo',
  plotId: id(),
  plantingId: '',
  date: '2026-01-01',
  hours: '',
  people: '',
  cubicMeters: '',
  quantity: '',
  unit: '',
  quality: '',
  destination: '',
  notes: '',
  inputs: [] as object[],
};
const problems = (result: { error?: { issues: { path: PropertyKey[] }[] } | undefined }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('insumos de una labor', () => {
  const line = { itemId: id(), lotId: '', quantity: '1,5' };

  it('con productos del almacén no hace falta cantidad, unidad ni nota', () => {
    expect(problems(activityInput.safeParse(activity))).toEqual(['quantity', 'unit', 'notes']);
    const once = activityInput.parse({ ...activity, inputs: [line] });
    expect(once.inputs).toEqual([{ ...line, lotId: null, quantity: 1.5 }]);
    expect(activityInput.parse(once)).toEqual(once);
  });
  it('avisa en la fila que está mal', () => {
    const inputs = [line, { ...line, itemId: id(), quantity: '0' }];
    expect(problems(activityInput.safeParse({ ...activity, inputs }))).toEqual(['inputs.1.quantity']);
    const twice = activityInput.safeParse({ ...activity, inputs: [line, line] });
    expect(problems(twice)).toEqual(['inputs.1.itemId']);
  });
  it('solo una cosecha entra en el almacén', () => {
    const entry = { itemId: id(), quantity: 2, lotCode: '', expiresAt: '' };
    const harvest = { ...activity, quantity: '2', unit: 'kg', notes: 'x', entry };
    expect(activityInput.parse({ ...harvest, kind: 'cosecha' }).entry?.quantity).toBe(2);
    expect(activityInput.parse({ ...harvest, kind: 'labor' }).entry).toBeNull();
  });
});

describe('almacén', () => {
  const move = {
    itemId: id(),
    kind: 'ajuste',
    quantity: '0',
    date: '2026-01-01',
    reason: '',
    lotId: '',
    lotCode: '',
    expiresAt: '',
  };
  it('un ajuste puede dejarlo en cero, pero pide el motivo', () => {
    expect(problems(movementInput.safeParse(move))).toEqual(['reason']);
    expect(problems(movementInput.safeParse({ ...move, kind: 'salida' }))).toEqual(['quantity']);
    const once = movementInput.parse({ ...move, reason: 'Recuento' });
    expect(movementInput.parse(once)).toEqual(once);
  });
  it('sin mínimo no avisa, aunque no quede nada', () => {
    expect([isLow({ quantity: 0, min: 0 }), isLow({ quantity: 1, min: 2 })]).toEqual([false, true]);
  });
  it('un artículo ya validado se puede volver a validar', () => {
    const form = { name: 'Abono', category: 'insumo', unit: ' kg ', min: '', unitCost: '0,385', cropId: '' };
    const once = itemInput.parse({ ...form, trackLots: false, notes: '' });
    expect([once.unit, once.unitCost]).toEqual(['kg', 0.385]);
    expect(itemInput.parse(once)).toEqual(once);
  });
});
