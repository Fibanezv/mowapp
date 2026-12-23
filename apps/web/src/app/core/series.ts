import {
  type ActivityView,
  CROP_FAMILIES,
  cropFamily,
  type CropFamily,
  type LotJourney,
  type OrderView,
  type PlotView,
} from '@mowapp/shared';
import { MONTHS } from './format';

/* Cálculos puros que alimentan los gráficos. No dependen de Angular y tienen pruebas propias. */

export interface PlotShape {
  plot: PlotView;
  family: CropFamily;
  points: string;
  cx: number;
  cy: number;
  width: number;
  /** Los surcos siguen el lado más largo de la parcela. */
  angle: number;
}

/** Proyecta los polígonos a un plano de 100 unidades de ancho. */
export function aerial(plots: PlotView[]): { shapes: PlotShape[]; height: number } {
  const all = plots.flatMap((p) => p.ring);
  if (!all.length) return { shapes: [], height: 60 };
  const lons = all.map((p) => p[0]);
  const lats = all.map((p) => p[1]);
  const west = Math.min(...lons);
  const north = Math.max(...lats);
  const squeeze = Math.cos((((north + Math.min(...lats)) / 2) * Math.PI) / 180);
  const scale = 100 / ((Math.max(...lons) - west) * squeeze || 1);
  const shapes = plots
    .filter((p) => p.ring.length > 3)
    .map((plot) => {
      const pts = plot.ring
        .slice(0, -1)
        .map(([lon, lat]) => [(lon - west) * squeeze * scale, (north - lat) * scale] as const);
      let longest = 0;
      let angle = 0;
      pts.forEach(([x, y], i) => {
        const [nx, ny] = pts[(i + 1) % pts.length]!;
        const length = Math.hypot(nx - x, ny - y);
        if (length > longest) [longest, angle] = [length, (Math.atan2(ny - y, nx - x) * 180) / Math.PI];
      });
      const xs = pts.map((p) => p[0]);
      return {
        plot,
        family: cropFamily(plot.crop),
        points: pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
        cx: xs.reduce((a, b) => a + b, 0) / pts.length,
        cy: pts.reduce((a, b) => a + b[1], 0) / pts.length,
        width: Math.max(...xs) - Math.min(...xs),
        angle: Math.round(angle),
      };
    });
  return { shapes, height: (north - Math.min(...lats)) * scale };
}

/** Semana del año, de 0 a 51, según el día. */
export function yearWeek(iso: string): number {
  const date = new Date(iso);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.min(51, Math.floor((date.getTime() - start) / 604_800_000));
}

export interface WheelRing {
  family: CropFamily;
  weeks: { week: number; minutes: number; level: number }[];
  total: number;
}

/** Horas registradas por familia de cultivo y semana, en cuatro intensidades. */
export function wheel(activities: ActivityView[]): WheelRing[] {
  const totals = new Map<string, number>();
  for (const a of activities) {
    if (!a.minutes) continue;
    const key = `${cropFamily(a.crop)}|${yearWeek(a.date)}`;
    totals.set(key, (totals.get(key) ?? 0) + a.minutes);
  }
  const max = Math.max(1, ...totals.values());
  return CROP_FAMILIES.flatMap((family) => {
    const weeks = Array.from({ length: 52 }, (_, week) => {
      const minutes = totals.get(`${family}|${week}`) ?? 0;
      return { week, minutes, level: Math.ceil(Math.sqrt(minutes / max) * 4) };
    }).filter((w) => w.minutes > 0);
    return weeks.length ? [{ family, weeks, total: weeks.reduce((s, w) => s + w.minutes, 0) }] : [];
  });
}

/** Metros cúbicos regados en cada una de las últimas 52 semanas; la última es la actual. */
export function waterWeeks(activities: ActivityView[], today: string): { from: string; m3: number }[] {
  const now = Date.parse(today);
  const weeks = Array.from({ length: 52 }, (_, i) => ({
    from: new Date(now - ((51 - i) * 7 + 6) * 86_400_000).toISOString().slice(0, 10),
    m3: 0,
  }));
  for (const a of activities) {
    const ago = Math.floor((now - Date.parse(a.date)) / 604_800_000);
    const week = weeks[51 - ago];
    if (a.liters && ago >= 0 && week) week.m3 += a.liters / 1000;
  }
  return weeks;
}

export function salesMonths(orders: OrderView[], today: string) {
  const [year = 0, month = 1] = today.split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 12 + i, 1));
    return { key: date.toISOString().slice(0, 7), label: MONTHS[date.getUTCMonth()]!, paid: 0, pending: 0 };
  });
  for (const o of orders) {
    const slot = months.find((m) => m.key === o.date.slice(0, 7));
    if (!slot) continue;
    slot.paid += o.paidCents;
    slot.pending += o.totalCents - o.paidCents;
  }
  return months;
}

export interface FlowPart {
  label: string;
  detail: string;
  quantity: number;
  kind: 'sale' | 'stock';
  top: number;
  height: number;
  ribbon: string;
}

/** Reparte el lote entre ventas y resto; el alto de cada cinta es proporcional a la cantidad. */
export function flow(lot: LotJourney): FlowPart[] {
  const rows = [
    ...lot.sales.map((s) => ({
      label: s.customer,
      detail: s.date,
      quantity: s.quantity,
      kind: 'sale' as const,
    })),
    ...(lot.remaining > 0
      ? [{ label: 'En almacén', detail: '', quantity: lot.remaining, kind: 'stock' as const }]
      : []),
  ];
  const total = rows.reduce((s, r) => s + r.quantity, 0) || 1;
  const gap = 3;
  const room = 100 - gap * (rows.length - 1);
  let from = 0;
  let top = 0;
  return rows.map((row) => {
    const span = (row.quantity / total) * 100;
    const height = (row.quantity / total) * room;
    const ribbon = `M0 ${from} C50 ${from} 50 ${top} 100 ${top} V${top + height} C50 ${top + height} 50 ${from + span} 0 ${from + span}Z`;
    const part = { ...row, top, height, ribbon };
    from += span;
    top += height + gap;
    return part;
  });
}

/** Altura del sol entre 0 (amanecer) y 1 (ocaso); null de noche. Horas en formato HH:mm. */
export function sunProgress(now: string, sunrise: string, sunset: string): number | null {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const p = (minutes(now) - minutes(sunrise)) / (minutes(sunset) - minutes(sunrise));
  return p >= 0 && p <= 1 ? p : null;
}

export function ringSegment(inner: number, outer: number, start: number, end: number): string {
  const at = (r: number, turn: number) => {
    const a = turn * 2 * Math.PI - Math.PI / 2;
    return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${at(outer, start)} A${outer} ${outer} 0 0 1 ${at(outer, end)} L${at(inner, end)} A${inner} ${inner} 0 0 0 ${at(inner, start)}Z`;
}
