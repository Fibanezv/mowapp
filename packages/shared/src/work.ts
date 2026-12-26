import { z } from 'zod';
import {
  ACTIVITY_KINDS,
  type ActivityKind,
  PRIORITIES,
  type Priority,
  type Repeat,
  REPEATS,
  TASK_STATUSES,
  type TaskStatus,
} from './catalog.js';
import { listQuery, placeQuery } from './contracts.js';
import {
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  pastDate,
  requiredId,
  unitPriceInput,
} from './inputs.js';
import { entryInput, inputLine } from './stock.js';

/* Trabajo: tareas, labores y cosechas. */

const none = <T extends z.ZodType>(schema: T) =>
  z.union([schema, z.literal(''), z.null()], 'Elige una opción de la lista').transform((v) => v || null);

export const taskInput = z
  .object({
    title: z.string().trim().min(2, 'Escribe al menos 2 letras').max(160, 'Es demasiado largo'),
    plotId: optionalId,
    assigneeId: optionalId,
    dueAt: optionalDate,
    priority: z.enum(PRIORITIES),
    kind: none(z.enum(ACTIVITY_KINDS)),
    repeat: none(z.enum(REPEATS)),
    notes: optionalText(2000),
  })
  .refine((t) => !t.repeat || t.dueAt, {
    path: ['dueAt'],
    message: 'Para repetirla hace falta una fecha',
  });
export type TaskInput = z.infer<typeof taskInput>;

export const taskPatch = z.object({ status: z.enum(TASK_STATUSES) });
export type TaskPatch = z.infer<typeof taskPatch>;
export const taskDate = z.object({ dueAt: optionalDate });
export type TaskDate = z.infer<typeof taskDate>;

export const taskQuery = listQuery.extend({
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
  state: z.enum(['open', 'done', 'all']).default('open'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  mine: z.enum(['true', 'false']).default('false'),
  ...placeQuery.shape,
  assigneeId: z.uuid().optional(),
});
export type TaskQuery = z.infer<typeof taskQuery>;

/** Siguiente fecha de una tarea que se repite. El 31 pasa al último día si el mes es más corto. */
export function nextDate(iso: string, repeat: Repeat): string {
  const date = new Date(iso);
  if (repeat === 'weekly' || repeat === 'biweekly')
    date.setUTCDate(date.getUTCDate() + (repeat === 'weekly' ? 7 : 14));
  else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + (repeat === 'monthly' ? 1 : 12));
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, last));
  }
  return date.toISOString().slice(0, 10);
}

/** Datos que tiene cada tipo de labor, además de la fecha, la duración y las notas. */
export const ACTIVITY_FIELDS: Record<ActivityKind, readonly ('water' | 'quantity' | 'harvest' | 'inputs')[]> =
  {
    labor: ['inputs'],
    riego: ['water', 'inputs'],
    insumo: ['inputs', 'quantity'],
    incidencia: [],
    cosecha: ['quantity', 'harvest'],
  };

/** En un riego, las horas son las que ha estado abierto: solo cuestan si se les pone precio a mano. */
export const hoursArePaid = (kind: string) => kind !== 'riego';

export const activityInput = z
  .object({
    kind: z.enum(ACTIVITY_KINDS),
    plotId: requiredId,
    plantingId: optionalId,
    date: pastDate,
    /** Por persona. */
    hours: optionalNumber(1000),
    people: optionalNumber(500, { decimals: 0, min: 1 }),
    /** Euros por hora de cada persona. Vacío: el de la empresa. Solo lo cambia quien lleva los costes. */
    hourCost: unitPriceInput.optional(),
    cubicMeters: optionalNumber(1_000_000, { decimals: 3 }),
    quantity: optionalNumber(100_000_000),
    unit: optionalText(20),
    quality: optionalText(40),
    destination: optionalText(80),
    notes: optionalText(2000),
    /** Tarea que se da por hecha al guardar la labor. */
    taskId: optionalId.optional(),
    /** Productos del almacén que se han gastado. */
    inputs: z.array(inputLine).max(30, 'Son demasiados materiales'),
    /** Cosecha: lo que entra ahora en el almacén. */
    entry: entryInput.nullable().optional(),
  })
  .superRefine((a, ctx) => {
    const need = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const fields = ACTIVITY_FIELDS[a.kind];
    const listed = fields.includes('inputs') && a.inputs.length > 0;
    if (listed)
      a.inputs.forEach((line, i) => {
        if (a.inputs.findIndex((x) => x.itemId === line.itemId && x.lotId === line.lotId) < i)
          ctx.addIssue({
            code: 'custom',
            path: ['inputs', i, 'itemId'],
            message: 'Este material ya está en la lista',
          });
      });
    // Un tratamiento se anota con material del almacén o, si no está allí, con su cantidad y unidad.
    if (fields.includes('quantity') && !listed) {
      if (!a.quantity) need('quantity', 'Escribe la cantidad');
      if (!a.unit) need('unit', 'Escribe la unidad: kg, l…');
    }
    if (a.kind === 'riego' && !a.cubicMeters && !a.hours)
      need('cubicMeters', 'Escribe el agua o las horas de riego');
    if (a.kind !== 'riego' && a.kind !== 'cosecha' && !(a.kind === 'insumo' && listed) && !a.notes)
      need('notes', 'Describe brevemente qué se hizo');
  })
  // Lo que no corresponde al tipo se descarta, por si se cambió de tipo con el formulario a medias.
  .transform((a) => {
    const fields = ACTIVITY_FIELDS[a.kind];
    const inputs = fields.includes('inputs') ? a.inputs : [];
    const quantity = fields.includes('quantity') && !inputs.length;
    const harvest = fields.includes('harvest');
    return {
      ...a,
      cubicMeters: fields.includes('water') ? a.cubicMeters : null,
      quantity: quantity ? a.quantity : null,
      unit: quantity ? a.unit : null,
      quality: harvest ? a.quality : null,
      destination: harvest ? a.destination : null,
      inputs,
      entry: harvest ? (a.entry ?? null) : null,
    };
  });
export type ActivityInput = z.infer<typeof activityInput>;

export const activityQuery = listQuery.extend({
  kind: z.enum(ACTIVITY_KINDS).optional(),
  ...placeQuery.shape,
  /** Quién la anotó. */
  authorId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['date', '-date', 'plot', '-plot', 'minutes', '-minutes']).default('-date'),
});
export type ActivityQuery = z.infer<typeof activityQuery>;
export const periodQuery = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });
export type PeriodQuery = z.infer<typeof periodQuery>;
export const harvestQuery = periodQuery.extend(placeQuery.shape);
export type HarvestQuery = z.infer<typeof harvestQuery>;
export const rangeQuery = z.object({ from: z.iso.date(), to: z.iso.date() });
export type RangeQuery = z.infer<typeof rangeQuery>;

export interface TaskView {
  id: string;
  title: string;
  /** `null`: de toda la empresa. */
  plotId: string | null;
  plotName: string | null;
  farmId: string | null;
  assigneeId: string | null;
  assignee: string | null;
  dueAt: string | null;
  status: TaskStatus;
  priority: Priority;
  kind: ActivityKind | null;
  repeat: Repeat | null;
  notes: string | null;
  /** Labor que se registró al terminarla. */
  activityId: string | null;
}

export interface ActivityView {
  id: string;
  kind: ActivityKind;
  date: string;
  plotId: string;
  farmId: string | null;
  plotName: string;
  plantingId: string | null;
  crop: string | null;
  /** Por persona. */
  minutes: number | null;
  people: number | null;
  liters: number | null;
  quantity: number | null;
  unit: string | null;
  quality: string | null;
  destination: string | null;
  notes: string | null;
  author: string | null;
  /** Productos del almacén que gastó. */
  inputs: {
    itemId: string;
    item: string;
    unit: string;
    lotId: string | null;
    lot: string | null;
    quantity: number;
  }[];
  /** Cosecha: lo que ya ha entrado en el almacén. */
  stored: number;
  /** `null` si quien consulta no lleva los costes. `hourCost` es `null` si las horas no tienen precio. */
  cost: { hourCost: number | null; labourCents: number; inputsCents: number } | null;
  /** Quien consulta puede corregirla o borrarla. */
  editable: boolean;
}

/** Total cosechado de un cultivo en una unidad. No se suman unidades distintas. */
export interface HarvestTotal {
  crop: string | null;
  unit: string;
  quantity: number;
  harvests: number;
  plots: { name: string; quantity: number }[];
  /** Lo que entró en el almacén. */
  stored: number;
  /** Lo que no entró, según el destino anotado. Sin nombre: no se anotó ninguno. */
  destinations: { name: string | null; quantity: number }[];
  qualities: { name: string | null; quantity: number }[];
}

export interface PersonView {
  id: string;
  name: string;
}
