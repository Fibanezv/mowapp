import { describe, expect, it } from 'vitest';
import {
  customerInput,
  isOverdue,
  lineCents,
  MAX_ORDER_CENTS,
  orderInput,
  paymentInput,
  pendingCents,
  returnInput,
} from './index.js';

const id = () => crypto.randomUUID();
const line = { itemId: id(), lotId: '', description: '', quantity: '1,5', unitPrice: '2,3333' };
const order = {
  key: id(),
  customerId: id(),
  date: '2026-01-10',
  dueAt: '',
  notes: '',
  lines: [line] as object[],
  confirm: false,
};
const problems = (result: { error?: { issues: { path: PropertyKey[] }[] } | undefined }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('importes', () => {
  it('redondea al céntimo sin los fallos de los decimales', () => {
    expect(lineCents(1.005, 1)).toBe(101);
    expect(lineCents(4, 0.215)).toBe(86);
    expect(lineCents(0.001, 4.9999)).toBe(0);
    expect(lineCents(1.5, 2.3333)).toBe(350);
    expect(lineCents(20_000, 1000)).toBe(MAX_ORDER_CENTS);
  });
  it('solo se debe lo confirmado y lo entregado', () => {
    const base = { totalCents: 1000, paidCents: 400, dueAt: '2026-01-10' };
    expect(pendingCents({ ...base, status: 'delivered' })).toBe(600);
    expect(pendingCents({ ...base, status: 'draft' })).toBe(0);
    expect(isOverdue({ ...base, status: 'confirmed' }, '2026-01-10')).toBe(false);
    expect(isOverdue({ ...base, status: 'confirmed' }, '2026-01-11')).toBe(true);
    expect(isOverdue({ ...base, status: 'confirmed', paidCents: 1000 }, '2026-01-11')).toBe(false);
  });
});

describe('formularios de ventas', () => {
  it('aceptan su propio resultado, porque se validan dos veces', () => {
    const once = orderInput.parse(order);
    expect(once.lines[0]).toMatchObject({ quantity: 1.5, unitPrice: 2.3333, lotId: null });
    expect(orderInput.parse(once)).toEqual(once);
    const customer = { name: 'Bar Uno', taxId: '', email: ' A@b.es ', phone: '' };
    const saved = customerInput.parse({ ...customer, address: '', deliveryAddress: '', notes: '' });
    expect(saved.email).toBe('a@b.es');
    expect(customerInput.parse(saved)).toEqual(saved);
    const paid = { key: id(), amount: '1.250,5', method: 'bizum', date: '2026-01-10', notes: '' };
    const payment = paymentInput.parse({ ...paid, refund: false });
    expect(payment.amount).toBe(1250.5);
    expect(paymentInput.parse(payment)).toEqual(payment);
  });
  it('avisan en la línea que está mal', () => {
    const lines = [line, { ...line, itemId: '', quantity: '0', unitPrice: '' }];
    const found = problems(orderInput.safeParse({ ...order, lines }));
    expect(found).toEqual(expect.arrayContaining(['lines.1.quantity', 'lines.1.unitPrice']));
    expect(problems(orderInput.safeParse({ ...order, lines: [{ ...line, itemId: '' }] }))).toEqual([
      'lines.0.description',
    ]);
    expect(problems(orderInput.safeParse({ ...order, lines: [] }))).toEqual(['lines']);
    const huge = { ...line, quantity: '100000', unitPrice: '1000' };
    expect(problems(orderInput.safeParse({ ...order, lines: [huge] }))).toEqual(['lines']);
  });
  it('el vencimiento no puede ser anterior al pedido ni una devolución ir vacía', () => {
    expect(problems(orderInput.safeParse({ ...order, dueAt: '2026-01-09' }))).toEqual(['dueAt']);
    const back = { key: id(), date: '2026-01-10', reason: '', lines: [{ lineId: id(), quantity: '' }] };
    expect(problems(returnInput.safeParse(back))).toEqual(['lines.0.quantity']);
  });
});
