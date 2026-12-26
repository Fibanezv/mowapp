import { z } from 'zod';
import type { ActivityKind, Irrigation, ItemCategory } from './catalog.js';
import type { FarmDesign, LandDesign } from './designs.js';
import type { TaskView } from './work.js';

/** Parámetros comunes a todos los listados. */
export const listQuery = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

/** `none`: parcelas que no están en ninguna finca. */
export const farmFilter = z.union([z.uuid(), z.literal('none')]).optional();
/** De qué finca, parcela o cultivo se quieren los datos; vacío, de toda la empresa. */
export const placeQuery = z.object({
  farmId: farmFilter,
  plotId: z.uuid().optional(),
  cropId: z.uuid().optional(),
});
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
  /** El elegido para la parcela o, si no, para su cultivo. */
  design: LandDesign | null;
  cropDesign: LandDesign | null;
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

/** Lo que comparten todas las pantallas: las fincas en uso, sus parcelas y las tareas. */
export interface Dashboard {
  farms: { id: string; name: string; design: FarmDesign | null }[];
  plots: PlotView[];
  tasks: TaskView[];
}

interface Figure {
  /** AAAA-MM */
  month: string;
  plotId: string | null;
  farmId: string | null;
  /** `null`: no se anotó el cultivo. */
  cropId: string | null;
}
export interface WorkFigure extends Figure {
  kind: ActivityKind;
  /** Cuántas labores. */
  count: number;
  minutes: number;
  liters: number;
  /** Lo cosechado que se anotó por peso. */
  harvestKg: number;
}
/** Sin parcela, no se sabe de dónde salió lo vendido. */
export interface SalesFigure extends Figure {
  paidCents: number;
  pendingCents: number;
}
/** Lo gastado, con el mismo cálculo que la sección de costes. Sin parcela, los costes generales. */
export interface CostFigure extends Figure {
  /** Mano de obra, material usado o gastos; los costes generales van con los gastos. */
  kind: 'labour' | 'inputs' | 'expenses';
  cents: number;
}
/** Horas, riego, cosecha, ventas y costes entre dos fechas. Lo que no se tiene permiso para ver es `null`. */
export interface Figures {
  work: WorkFigure[];
  sales: SalesFigure[] | null;
  costs: CostFigure[] | null;
  /** Lo que falta por cobrar de todos los pedidos, sean de las fechas que sean. */
  owed: { pendingCents: number; overdueCents: number } | null;
}

/** Estado del cielo. */
export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

export interface Weather {
  plotId: string;
  temperature: number;
  feelsLike: number;
  /** Humedad del aire, en %. */
  humidity: number;
  /** A 6 cm; `null` si no se sabe. */
  soilTemperature: number | null;
  sky: Sky;
  windKmh: number;
  gustKmh: number;
  windDirection: number;
  cloudCover: number;
  isDay: boolean;
  sunrise: string;
  sunset: string;
  days: {
    date: string;
    sky: Sky;
    min: number;
    max: number;
    rainMm: number;
    rainChance: number;
    /** Racha más fuerte, en km/h. */
    gustMax: number;
  }[];
  /** Lo llovido en los siete días anteriores a hoy. */
  pastRainMm: number;
  fetchedAt: string;
  stale: boolean;
}
