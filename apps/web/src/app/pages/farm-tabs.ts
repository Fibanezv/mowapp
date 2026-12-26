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
export type FarmPageId = (typeof FARM_PAGES)[number]['id'];

/** `/campo/fincas/:id` y, detrás, una de sus pestañas. */
export function farmFile(url: UrlSegment[]) {
  const [campo, fincas, id, ver] = url;
  if (campo?.path !== 'campo' || fincas?.path !== 'fincas' || !id || url.length > 4) return null;
  if (ver && !FARM_PAGES.some((p) => p.id === ver.path)) return null;
  return { consumed: url, posParams: { id, ...(ver && { ver }) } };
}
