import { describe, expect, it } from 'vitest';
import {
  activityInput,
  nextDate,
  optionalNumber,
  organizationInput,
  type Position,
  ringArea,
  ringCenter,
  ringProblem,
} from './index.js';

const square: Position[] = [
  [0, 0],
  [0.001, 0],
  [0.001, 0.001],
  [0, 0.001],
];

describe('contorno', () => {
  it('mide la superficie sin que importe el sentido', () => {
    // 0,001° son 111,32 m en el ecuador.
    expect(ringArea(square)).toBeCloseTo(1.239, 2);
    expect(ringArea([...square].reverse())).toBeCloseTo(ringArea(square), 6);
  });
  it('encuentra el centro aunque haya puntos amontonados en un lado', () => {
    const [x, y] = ringCenter([...square.slice(0, 2), [0.001, 0.0002], [0.001, 0.0004], ...square.slice(2)]);
    expect([x, y].map((n) => +n.toFixed(6))).toEqual([0.0005, 0.0005]);
  });
  it('detecta lados cruzados y contornos sin superficie', () => {
    const [a, b, c, d] = square as [Position, Position, Position, Position];
    expect(ringProblem(square)).toBeNull();
    expect(ringProblem([a, c, b, d])).toMatch(/cruzan/);
    expect(ringProblem([a, b])).toMatch(/tres/);
    expect(ringProblem([a, b, [0.002, 0]])).toMatch(/pequeño/);
  });
});

describe('formularios', () => {
  it.each([
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['1.234,5', 1234.5],
    ['', null],
    [null, null],
    [7, 7],
  ])('lee el número %j', (text, value) => expect(optionalNumber(1e6).parse(text)).toBe(value));
  it.each(['1.500', 'doce', '-3', '1e9'])('rechaza el número %j', (text) =>
    expect(optionalNumber(1e6).safeParse(text).success).toBe(false),
  );
  it('un formulario ya validado se puede volver a validar', () => {
    const once = organizationInput.parse({
      name: 'Finca',
      taxId: '',
      address: '',
      phone: '',
      areaUnit: 'ha',
    });
    expect(organizationInput.parse(once)).toEqual(once);
  });
  it('descarta lo que no corresponde al tipo de labor', () => {
    const base = { plotId: crypto.randomUUID(), plantingId: '', date: '2026-01-01', hours: '1', people: '' };
    const rest = {
      cubicMeters: '4',
      quantity: '3',
      unit: 'kg',
      quality: 'Extra',
      destination: '',
      notes: 'x',
      inputs: [],
    };
    const labor = activityInput.parse({ ...base, ...rest, kind: 'labor' });
    expect([labor.cubicMeters, labor.quantity, labor.quality]).toEqual([null, null, null]);
    expect(activityInput.safeParse({ ...base, ...rest, kind: 'labor', date: '2999-01-01' }).success).toBe(
      false,
    );
  });
});

describe('repetición', () => {
  it.each([
    ['2026-12-28', 'weekly', '2027-01-04'],
    ['2026-01-31', 'monthly', '2026-02-28'],
    ['2028-02-29', 'yearly', '2029-02-28'],
  ] as const)('%s %s → %s', (from, repeat, to) => expect(nextDate(from, repeat)).toBe(to));
});
