import type { UrlSegment } from '@angular/router';

/** Pestañas de la ficha de una finca, después del resumen. */
export const FARM_PAGES = [
  { id: 'parcelas', label: 'Parcelas' },
  { id: 'cultivos', label: 'Cultivos' },
  { id: 'tareas', label: 'Tareas' },
  { id: 'labores', label: 'Labores' },
  { id: 'cosechas', label: 'Cosechas' },
  { id: 'resultado', label: 'Resultado' },
] as const;
export type PlacePageId = (typeof FARM_PAGES)[number]['id'];
/** Las de una parcela: las mismas, sin sus parcelas. */
export const PLOT_PAGES = FARM_PAGES.filter((p) => p.id !== 'parcelas');

/** Las de un cultivo. Las tareas son de una parcela, no de lo que lleva plantado. */
export const CROP_PAGES = FARM_PAGES.filter((p) => p.id !== 'cultivos' && p.id !== 'tareas');

/** Las de una campaña: sus siembras y lo que se hizo entre sus fechas. */
export const CAMPAIGN_PAGES = FARM_PAGES.filter((p) => p.id !== 'parcelas' && p.id !== 'tareas');

/** `/campo/<sección>/:id` y, detrás, una de sus pestañas. */
const file = (section: string, pages: readonly { id: string }[]) => (url: UrlSegment[]) => {
  const [campo, own, id, ver] = url;
  if (campo?.path !== 'campo' || own?.path !== section || !id || url.length > 4) return null;
  if (ver && !pages.some((p) => p.id === ver.path)) return null;
  return { consumed: url, posParams: { id, ...(ver && { ver }) } };
};
export const farmFile = file('fincas', FARM_PAGES);
export const campaignFile = file('campanas', CAMPAIGN_PAGES);
export const cropFile = file('cultivos', CROP_PAGES);
export const plotFile = file('parcelas', PLOT_PAGES);
