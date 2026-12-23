import { cropFamily, type CropFamily, type PlotView } from '@mowapp/shared';
import { MONTHS } from './format';

/* Cálculos puros que alimentan los gráficos. No dependen de Angular y tienen pruebas propias. */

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
  notes: null,
  archived: false,
  center: null,
  ring: [],
};

export interface PlotShape {
  plot: PlotView;
  /** `null`: sin cultivo. */
  family: CropFamily | null;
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
        family: cropFamily(plot.crop),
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

/** Los doce últimos meses, terminando en el actual. */
function lastMonths(today: string): Month[] {
  const [year = 0, month = 1] = today.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 12 + i, 1));
    return { key: date.toISOString().slice(0, 7), label: MONTHS[date.getUTCMonth()]!, value: 0 };
  });
}

/** Suma por mes la cantidad que se indique; lo que queda fuera de los doce meses se descarta. */
export function monthly<T extends { date: string }>(
  rows: T[],
  today: string,
  amount: (row: T) => number,
): Month[] {
  const months = lastMonths(today);
  for (const row of rows) {
    const slot = months.find((m) => m.key === row.date.slice(0, 7));
    if (slot) slot.value += amount(row);
  }
  return months;
}
