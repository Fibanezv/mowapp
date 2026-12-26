import type { CampaignView, PlantingView, PlotView } from '@mowapp/shared';
import { areaOf } from './areas';
import { longDate } from './format';

export interface CampaignState {
  label: string;
  /** Hay que hacer algo con ella. */
  warn?: boolean;
}

/** En qué punto está una campaña. Las fechas van como AAAA-MM-DD. */
export function stateOf(c: CampaignView, today: string): CampaignState {
  if (c.closed) return { label: 'Cerrada' };
  if (!c.startDate && !c.endDate) return { label: 'Sin fechas', warn: true };
  if (c.startDate && c.startDate > today) return { label: 'Sin empezar' };
  return c.endDate && c.endDate < today
    ? { label: 'Terminada, sin cerrar', warn: true }
    : { label: 'En curso' };
}

/** Qué día es de los que dura; `null` si le falta alguna fecha. */
export function progressOf({ startDate, endDate }: CampaignView, today: string) {
  if (!startDate || !endDate) return null;
  const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const total = days(startDate, endDate);
  return { day: Math.min(total, Math.max(0, days(startDate, today))), total };
}

export function datesOf(c: CampaignView) {
  if (c.startDate && c.endDate) return `Del ${longDate(c.startDate)} al ${longDate(c.endDate)}`;
  if (c.startDate) return `Desde el ${longDate(c.startDate)}`;
  return c.endDate ? `Hasta el ${longDate(c.endDate)}` : 'Sin fechas';
}

/** Lo sembrado, por cultivo y de más a menos superficie. Una parcela cuenta una vez en cada cultivo. */
export function sown(plantings: PlantingView[], plots: PlotView[]) {
  return [...new Set(plantings.map((p) => p.crop))]
    .map((name) => {
      const ids = new Set(plantings.filter((p) => p.crop === name).map((p) => p.plotId));
      return { name, crop: name, areaHa: areaOf(plots.filter((p) => ids.has(p.id))) };
    })
    .sort((a, b) => b.areaHa - a.areaHa || a.name.localeCompare(b.name));
}
