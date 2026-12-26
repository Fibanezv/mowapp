import type { FarmDesign, PlotView } from '@mowapp/shared';
import { aerial, type PlotShape } from './series';

/** Una finca con sus parcelas y su plano. `none`: las parcelas que no están en ninguna. */
export interface Site {
  id: string;
  name: string;
  /** Paisaje elegido. Vacío: se dibuja su plano. */
  design: FarmDesign | null;
  plots: PlotView[];
  scene: { shapes: PlotShape[]; height: number };
}

/** Cada finca tiene su plano: pueden estar a kilómetros unas de otras. */
export function groupByFarm(farms: Pick<Site, 'id' | 'name' | 'design'>[], plots: PlotView[]): Site[] {
  const known = new Set(farms.map((f) => f.id));
  const loose = plots.filter((p) => !p.farmId || !known.has(p.farmId));
  const site = (farm: Pick<Site, 'id' | 'name' | 'design'>, own: PlotView[]) => ({
    ...farm,
    plots: own,
    scene: aerial(own),
  });
  return [
    ...farms.map((f) =>
      site(
        f,
        plots.filter((p) => p.farmId === f.id),
      ),
    ),
    ...(loose.length ? [site({ id: 'none', name: 'Sin finca', design: null }, loose)] : []),
  ];
}
