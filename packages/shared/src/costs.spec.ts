import { describe, expect, it } from 'vitest';
import {
  activityInput,
  expenseInput,
  movementInput,
  purchaseInput,
  purchasePatch,
  receiptInput,
  supplierInput,
} from './index.js';

const id = () => crypto.randomUUID();
const line = {
  itemId: id(),
  description: '',
  quantity: '100',
  unitPrice: '0,4275',
  lotCode: '',
  expiresAt: '',
};
const purchase = {
  key: id(),
  supplierId: id(),
  date: '2026-01-10',
  reference: ' F-12 ',
  notes: '',
  lines: [line] as object[],
  receive: false,
};
const expense = {
  category: 'agua',
  concept: '',
  date: '2026-01-10',
  amount: '12,5',
  supplierId: '',
  plotId: '',
  plantingId: '',
  notes: '',
};
const problems = (result: { error?: { issues: { path: PropertyKey[] }[] } | undefined }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('formularios de compras y gastos', () => {
  it('aceptan su propio resultado, porque se validan dos veces', () => {
    const bought = purchaseInput.parse(purchase);
    expect(bought.reference).toBe('F-12');
    expect(bought.lines[0]).toMatchObject({ quantity: 100, unitPrice: 0.4275, lotCode: null });
    expect(purchaseInput.parse(bought)).toEqual(bought);
    const spent = expenseInput.parse(expense);
    expect(spent.amount).toBe(12.5);
    expect(expenseInput.parse(spent)).toEqual(spent);
    const lines = [{ lineId: id(), lotCode: 'A', expiresAt: '' }];
    const receipt = receiptInput.parse({ date: '2026-01-11', lines });
    expect(receiptInput.parse(receipt)).toEqual(receipt);
    const contact = { name: 'Agro Uno', taxId: '', email: '', phone: '', address: '', notes: '' };
    expect(supplierInput.parse(supplierInput.parse(contact))).toMatchObject({ email: null });
  });
  it('avisan en la línea que está mal', () => {
    const lines = [line, { ...line, itemId: '', quantity: '', unitPrice: '' }];
    expect(problems(purchaseInput.safeParse({ ...purchase, lines }))).toEqual(
      expect.arrayContaining(['lines.1.quantity', 'lines.1.unitPrice']),
    );
    expect(problems(purchaseInput.safeParse({ ...purchase, lines: [] }))).toEqual(['lines']);
    const wrong = { ...purchase, lines: [{ lineId: id(), unitPrice: '' }] };
    expect(problems(purchasePatch.safeParse(wrong))).toEqual(['lines.0.unitPrice']);
    expect(problems(expenseInput.safeParse({ ...expense, amount: '0' }))).toEqual(['amount']);
  });
  it('un regalo se puede comprar a cero', () => {
    const free = { ...purchase, lines: [{ ...line, unitPrice: '0' }] };
    expect(purchaseInput.parse(free).lines[0]!.unitPrice).toBe(0);
  });
});

describe('precios opcionales', () => {
  const movement = {
    itemId: id(),
    kind: 'entrada',
    quantity: '5',
    date: '2026-01-10',
    reason: '',
    lotId: '',
    lotCode: '',
    expiresAt: '',
  };
  it('solo una entrada lleva precio', () => {
    expect(movementInput.parse({ ...movement, unitCost: '1,2' }).unitCost).toBe(1.2);
    expect(movementInput.parse(movement).unitCost).toBeUndefined();
    expect(movementInput.parse({ ...movement, kind: 'salida', unitCost: '1,2' }).unitCost).toBeNull();
  });
  it('en una labor se distingue no enviarlo de dejarlo vacío', () => {
    const activity = {
      kind: 'labor',
      plotId: id(),
      plantingId: '',
      date: '2026-01-10',
      hours: '1',
      people: '',
      cubicMeters: '',
      quantity: '',
      unit: '',
      quality: '',
      destination: '',
      notes: 'Poda',
      inputs: [],
    };
    expect(activityInput.parse(activity).hourCost).toBeUndefined();
    expect(activityInput.parse({ ...activity, hourCost: '' }).hourCost).toBeNull();
    expect(activityInput.parse({ ...activity, hourCost: '0' }).hourCost).toBe(0);
  });
});
