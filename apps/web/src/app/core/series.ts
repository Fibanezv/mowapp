import { cropFamily, type LandDesign, type PlotView } from '@mowapp/shared';
import { MONTHS } from './format';

/* Cálculos puros que alimentan los gráficos. No dependen de Angular y tienen pruebas propias. */

/** Manda lo elegido para la parcela; después, lo de su cultivo y, si no, lo que dice su nombre. */
export const coverOf = (plot: Pick<PlotView, 'design' | 'cropDesign' | 'crop'>) =>
  plot.design ?? plot.cropDesign ?? cropFamily(plot.crop);

/** Para dibujar parcelas que no salen de la base de datos. */
export const SAMPLE_PLOT: PlotView = {
  id: '',
  name: '',
  kind: 'parcela',
  crop: null,
  variety: null,
  plantedAt: null,
  areaHa: null,
  declaredAreaHa: null,
  location: null,
  farmId: null,
  irrigation: null,
  soil: null,
  reference: null,
  design: null,
  cropDesign: null,
  notes: null,
  archived: false,
  center: null,
  ring: [],
};

export interface PlotShape {
  plot: PlotView;
  /** Cómo se dibuja: `null`, tierra sin sembrar. */
  cover: LandDesign | null;
  points: string;
  corners: [number, number][];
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
        cover: coverOf(plot),
        corners: pts.map(([x, y]) => [x, y] as [number, number]),
        points: pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
        cx: xs.reduce((a, b) => a + b, 0) / pts.length,
        cy: pts.reduce((a, b) => a + b[1], 0) / pts.length,
        width: Math.max(...xs) - Math.min(...xs),
        angle: Math.round(angle),
      };
    });
  return { shapes, height: (north - Math.min(...lats)) * scale };
}

export interface Month {
  key: string;
  label: string;
  value: number;
}

export interface Period {
  from: string;
  to: string;
}

const month = (date: string) => {
  const [year = 0, n = 1] = date.split('-').map(Number);
  return year * 12 + n - 1;
};
const firstDay = (n: number) => new Date(Date.UTC(Math.floor(n / 12), n % 12, 1)).toISOString().slice(0, 10);

/** Los doce últimos meses, terminando en el actual. */
export const lastYear = (today: string): Period => ({ from: firstDay(month(today) - 11), to: today });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Dos fechas de la dirección, si forman un periodo que se pueda dibujar: hasta 24 meses. */
export function readPeriod(from?: string | null, to?: string | null): Period | null {
  if (!from || !to || !DAY.test(from) || !DAY.test(to) || to < from) return null;
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return null;
  return month(to) - month(from) < 24 ? { from, to } : null;
}

/** Suma por mes la cantidad que se indique, con todos los meses del periodo aunque estén vacíos. */
export function monthly<T extends { month: string }>(
  rows: T[],
  { from, to }: Period,
  amount: (row: T) => number,
): Month[] {
  const months: Month[] = Array.from({ length: month(to) - month(from) + 1 }, (_, i) => {
    const key = firstDay(month(from) + i).slice(0, 7);
    return { key, label: MONTHS[Number(key.slice(5)) - 1]!, value: 0 };
  });
  for (const row of rows) {
    const slot = months.find((m) => m.key === row.month);
    if (slot) slot.value += amount(row);
  }
  return months;
}
