import { z } from 'zod';
import type { Irrigation, ItemCategory } from './catalog.js';
import type { OrderView } from './sales.js';
import type { ActivityView, TaskView } from './work.js';

/** Parámetros comunes a todos los listados. */
export const listQuery = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

/** `none`: parcelas que no están en ninguna finca. */
export const farmFilter = z.union([z.uuid(), z.literal('none')]).optional();
/** De qué finca o parcela se quieren los datos; vacío, de toda la empresa. */
export const placeQuery = z.object({ farmId: farmFilter, plotId: z.uuid().optional() });
export type PlaceQuery = z.infer<typeof placeQuery>;

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

/** Longitud y latitud, en ese orden (GeoJSON). */
export type Position = [number, number];

export interface PlotView {
  id: string;
  name: string;
  kind: string;
  crop: string | null;
  variety: string | null;
  plantedAt: string | null;
  /** La escrita a mano o, si no hay, la del contorno. */
  areaHa: number | null;
  declaredAreaHa: number | null;
  location: string | null;
  farmId: string | null;
  irrigation: Irrigation | null;
  soil: string | null;
  /** Catastro o SIGPAC. */
  reference: string | null;
  notes: string | null;
  archived: boolean;
  center: Position | null;
  ring: Position[];
}

export interface StockView {
  id: string;
  name: string;
  category: ItemCategory;
  unit: string;
  quantity: number;
  min: number;
}

/** Recorrido de un lote: de la parcela al cliente. */
export interface LotJourney {
  id: string;
  lot: string;
  item: string;
  unit: string;
  plotId: string | null;
  plotName: string | null;
  harvestedAt: string | null;
  entered: number;
  remaining: number;
  /** Vacío del todo (`null`) si quien consulta no puede ver las ventas. */
  sales: { orderId: string; customer: string; quantity: number; date: string }[] | null;
}

export interface Dashboard {
  /** Las que están en uso, por nombre. */
  farms: { id: string; name: string }[];
  plots: PlotView[];
  tasks: TaskView[];
  /** Actividad de los últimos doce meses. */
  activities: ActivityView[];
  stock: StockView[];
  /** Los últimos de toda la empresa. */
  lots: LotJourney[];
  /** Pedidos confirmados y entregados de los últimos doce meses. `null` si quien consulta no puede ver las ventas. */
  orders: OrderView[] | null;
  /** Lo que falta por cobrar de todos los pedidos, también los más antiguos. */
  owed: { pendingCents: number; overdueCents: number } | null;
}

/** Lo que cambia en el panel al elegir otro periodo o una campaña. */
export type PeriodFigures = Pick<Dashboard, 'activities' | 'orders'>;

export interface Weather {
  plotId: string;
  temperature: number;
  windKmh: number;
  windDirection: number;
  cloudCover: number;
  isDay: boolean;
  sunrise: string;
  sunset: string;
  days: { date: string; min: number; max: number; rainMm: number; rainChance: number; windMax: number }[];
  fetchedAt: string;
  stale: boolean;
}
