import type { CampaignView, PlotView } from '@mowapp/shared';

/** Superficie y número de parcelas de un grupo. */
export interface AreaGroup {
  name: string;
  plots: number;
  areaHa: number;
}

export const areaOf = (plots: PlotView[]) => plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0);

/** Reparte la superficie por lo que diga `key`, de mayor a menor. */
export function areaBy(plots: PlotView[], key: (plot: PlotView) => string): AreaGroup[] {
  const groups = new Map<string, AreaGroup>();
  for (const plot of plots) {
    const name = key(plot);
    const group = groups.get(name) ?? { name, plots: 0, areaHa: 0 };
    groups.set(name, { name, plots: group.plots + 1, areaHa: group.areaHa + (plot.areaHa ?? 0) });
  }
  return [...groups.values()].sort((a, b) => b.areaHa - a.areaHa || a.name.localeCompare(b.name));
}

/** La campaña abierta en la que cae hoy; si no hay, la abierta que empezó más tarde. */
export function currentCampaign(campaigns: CampaignView[], today: string): CampaignView | null {
  const open = campaigns.filter((c) => !c.closed);
  const inside = open.find((c) => c.startDate && c.startDate <= today && (!c.endDate || today <= c.endDate));
  return inside ?? [...open].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0] ?? null;
}
