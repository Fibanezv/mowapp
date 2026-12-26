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

/** Las de un artículo y las de un lote del almacén. */
export const ITEM_PAGES = [
  { id: 'lotes', label: 'Lotes' },
  { id: 'movimientos', label: 'Movimientos' },
] as const;
export const LOT_PAGES = ITEM_PAGES.filter((p) => p.id === 'movimientos');

/** Las de un cliente, un proveedor y una persona del equipo. */
export const CUSTOMER_PAGES = [{ id: 'pedidos', label: 'Pedidos' }] as const;
export const SUPPLIER_PAGES = [
  { id: 'compras', label: 'Compras' },
  { id: 'gastos', label: 'Gastos' },
] as const;
export const PERSON_PAGES = [
  { id: 'tareas', label: 'Tareas' },
  { id: 'labores', label: 'Labores' },
] as const;

/** `/<parte>/<sección>/:id` y, detrás, una de sus pestañas. */
const file =
  (section: string, pages: readonly { id: string }[], part = 'campo') =>
  (url: UrlSegment[]) => {
    const [root, own, id, ver] = url;
    if (root?.path !== part || own?.path !== section || !id || url.length > 4) return null;
    if (ver && !pages.some((p) => p.id === ver.path)) return null;
    return { consumed: url, posParams: { id, ...(ver && { ver }) } };
  };
export const farmFile = file('fincas', FARM_PAGES);
export const campaignFile = file('campanas', CAMPAIGN_PAGES);
export const cropFile = file('cultivos', CROP_PAGES);
export const plotFile = file('parcelas', PLOT_PAGES);
export const itemFile = file('articulos', ITEM_PAGES, 'almacen');
export const lotFile = file('lotes', LOT_PAGES, 'almacen');

/** Lo mismo cuando la sección cuelga de la raíz: `/<sección>/:id`. */
const rootFile = (section: string, pages: readonly { id: string }[]) => {
  const inner = file(section, pages);
  return (url: UrlSegment[]) => {
    const found = inner([{ path: 'campo' } as UrlSegment, ...url]);
    return found && { ...found, consumed: url };
  };
};
export const customerFile = rootFile('clientes', CUSTOMER_PAGES);
export const supplierFile = rootFile('proveedores', SUPPLIER_PAGES);
export const personFile = rootFile('equipo', PERSON_PAGES);
