import type { ActivityView, LotJourney, OrderView, PlotView } from '@mowapp/shared';
import { describe, expect, it } from 'vitest';
import { dueLabel, duration } from './format';
import { aerial, flow, salesMonths, sunProgress, waterWeeks, wheel, yearWeek } from './series';

const activity = (over: Partial<ActivityView>): ActivityView => ({
  id: 'a',
  kind: 'labor',
  date: '2026-12-23',
  plotId: 'p',
  plotName: 'P',
  crop: 'Encina',
  minutes: null,
  liters: null,
  quantity: null,
  unit: null,
  notes: null,
  ...over,
});

describe('vista aérea', () => {
  it('conserva la proporción y orienta los surcos por el lado largo', () => {
    const ring: PlotView['ring'] = [
      [0, 0],
      [0.02, 0],
      [0.02, -0.01],
      [0, -0.01],
      [0, 0],
    ];
    const { shapes, height } = aerial([
      {
        id: 'p',
        name: 'P',
        kind: 'parcela',
        crop: 'Trigo',
        variety: null,
        plantedAt: null,
        areaHa: 1,
        location: null,
        center: null,
        ring,
      },
    ]);
    expect(height).toBeCloseTo(50, 0);
    expect(shapes[0]).toMatchObject({ family: 'cereal', width: 100 });
    expect(Math.abs(shapes[0]!.angle) % 180).toBe(0);
  });
  it('no falla sin parcelas', () => expect(aerial([]).shapes).toEqual([]));
});

describe('series', () => {
  it('sitúa el último día del año en la última semana', () => {
    expect(yearWeek('2026-01-01')).toBe(0);
    expect(yearWeek('2026-12-31')).toBe(51);
  });
  it('agrupa las horas por cultivo', () => {
    const rings = wheel([
      activity({ minutes: 60 }),
      activity({ minutes: 30 }),
      activity({ minutes: null, crop: 'Viña' }),
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toMatchObject({ family: 'trufa', total: 90 });
    expect(rings[0]!.weeks[0]!.level).toBe(4);
  });
  it('suma el agua en su semana y descarta lo antiguo y lo futuro', () => {
    const weeks = waterWeeks(
      [
        activity({ liters: 5000 }),
        activity({ liters: 2000, date: '2026-12-17' }),
        activity({ liters: 1000, date: '2026-12-16' }),
        activity({ liters: 9000, date: '2025-01-01' }),
        activity({ liters: 9000, date: '2027-01-05' }),
      ],
      '2026-12-23',
    );
    expect(weeks.at(-1)).toEqual({ from: '2026-12-17', m3: 7 });
    expect(weeks.at(-2)!.m3).toBe(1);
    expect(weeks.reduce((s, w) => s + w.m3, 0)).toBe(8);
  });
  it('separa cobrado y pendiente por mes', () => {
    const order: OrderView = { id: 'o', customer: 'C', date: '2026-12-01', totalCents: 1000, paidCents: 400 };
    const months = salesMonths([order], '2026-12-23');
    expect(months).toHaveLength(12);
    expect(months[0]!.key).toBe('2026-01');
    expect(months[11]).toMatchObject({ key: '2026-12', label: 'dic', paid: 400, pending: 600 });
  });
  it('reparte el lote completo', () => {
    const lot: LotJourney = {
      lot: 'L',
      item: 'Trufa',
      unit: 'kg',
      plotId: null,
      plotName: null,
      harvestedAt: null,
      entered: 4,
      remaining: 1,
      sales: [{ customer: 'A', quantity: 3, date: '2026-12-01' }],
    };
    const parts = flow(lot);
    expect(parts.map((p) => p.kind)).toEqual(['sale', 'stock']);
    expect(parts[0]!.height / parts[1]!.height).toBeCloseTo(3);
    expect(parts.at(-1)!.top + parts.at(-1)!.height).toBeCloseTo(100);
  });
  it('calcula la posición del sol', () => {
    expect(sunProgress('12:00', '08:00', '16:00')).toBe(0.5);
    expect(sunProgress('22:00', '08:00', '16:00')).toBeNull();
  });
});

describe('formato', () => {
  it('explica los vencimientos', () => {
    expect(dueLabel('2026-12-23', '2026-12-23')).toBe('Hoy');
    expect(dueLabel('2026-12-21', '2026-12-23')).toBe('Hace 2 días');
    expect(dueLabel(null)).toBe('Sin fecha');
  });
  it('escribe duraciones', () => {
    expect(duration(90)).toBe('1 h 30 min');
    expect(duration(120)).toBe('2 h');
    expect(duration(0)).toBe('0 min');
  });
});
