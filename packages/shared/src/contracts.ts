import { z } from 'zod';
import {
  ACTIVITY_KINDS,
  type ActivityKind,
  type Priority,
  TASK_STATUSES,
  type TaskStatus,
} from './catalog.js';

/** Parámetros comunes a todos los listados. */
export const listQuery = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

export const activityQuery = listQuery.extend({
  kind: z.enum(ACTIVITY_KINDS).optional(),
  plotId: z.uuid().optional(),
  sort: z.enum(['date', '-date', 'plot', '-plot', 'minutes', '-minutes']).default('-date'),
});
export type ActivityQuery = z.infer<typeof activityQuery>;

export const taskPatch = z.object({ status: z.enum(TASK_STATUSES) });
export type TaskPatch = z.infer<typeof taskPatch>;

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
  areaHa: number | null;
  location: string | null;
  center: Position | null;
  ring: Position[];
}

export interface TaskView {
  id: string;
  title: string;
  plotId: string | null;
  dueAt: string | null;
  status: TaskStatus;
  priority: Priority;
}

export interface ActivityView {
  id: string;
  kind: ActivityKind;
  date: string;
  plotId: string;
  plotName: string;
  crop: string | null;
  minutes: number | null;
  liters: number | null;
  quantity: number | null;
  unit: string | null;
  notes: string | null;
}

export interface StockView {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  min: number;
}

/** Recorrido de un lote: de la parcela al cliente. */
export interface LotJourney {
  lot: string;
  item: string;
  unit: string;
  plotId: string | null;
  plotName: string | null;
  harvestedAt: string | null;
  entered: number;
  remaining: number;
  /** Vacío del todo (`null`) si quien consulta no puede ver las ventas. */
  sales: { customer: string; quantity: number; date: string }[] | null;
}

export interface OrderView {
  id: string;
  customer: string;
  date: string;
  totalCents: number;
  paidCents: number;
}

export interface Dashboard {
  plots: PlotView[];
  tasks: TaskView[];
  /** Actividad de los últimos doce meses. */
  activities: ActivityView[];
  stock: StockView[];
  lots: LotJourney[];
  /** `null` si quien consulta no puede ver las ventas. */
  orders: OrderView[] | null;
}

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
