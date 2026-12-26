import { z } from 'zod';
import { ITEM_CATEGORIES, type ItemCategory, MOVEMENT_KINDS, type MovementKind } from './catalog.js';
import { GOODS_DESIGNS, type GoodsDesign, optionalDesign } from './designs.js';
import { listQuery, type StockView } from './contracts.js';
import {
  nameInput,
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  pastDate,
  requiredId,
  unitPriceInput,
} from './inputs.js';

/* Almacén: artículos, movimientos y lotes. */

const MAX_STOCK = 100_000_000;
export const stockQuantity = optionalNumber(MAX_STOCK, { decimals: 3 });
export const someQuantity = stockQuantity.transform((n, ctx): number => {
  if (n) return n;
  ctx.addIssue({ code: 'custom', message: 'Escribe la cantidad' });
  return z.NEVER;
});

export const itemInput = z.object({
  name: nameInput,
  category: z.enum(ITEM_CATEGORIES),
  unit: z.string().trim().min(1, 'Escribe la unidad: kg, l…').max(20, 'Es demasiado largo'),
  /** Por debajo de esta cantidad se avisa. Vacío o cero: sin aviso. */
  min: stockQuantity,
  /** Euros por unidad. */
  unitCost: unitPriceInput,
  cropId: optionalId,
  trackLots: z.boolean(),
  design: optionalDesign(GOODS_DESIGNS),
  notes: optionalText(2000),
});
export type ItemInput = z.infer<typeof itemInput>;

/** Entrada de una cosecha en el almacén. El lote solo hace falta si el artículo los lleva. */
export const entryInput = z.object({
  itemId: requiredId,
  quantity: someQuantity,
  lotCode: optionalText(80),
  expiresAt: optionalDate,
});
export type EntryInput = z.infer<typeof entryInput>;

/** Producto del almacén gastado en una labor. */
export const inputLine = z.object({
  itemId: requiredId,
  lotId: optionalId,
  quantity: someQuantity,
});
export type InputLine = z.infer<typeof inputLine>;

export const movementInput = z
  .object({
    itemId: requiredId,
    kind: z.enum(MOVEMENT_KINDS),
    /** En un ajuste, lo que hay de verdad; en los demás, lo que entra o sale. */
    quantity: stockQuantity,
    date: pastDate,
    reason: optionalText(160),
    /** Lote que ya existe, para salidas y ajustes. */
    lotId: optionalId,
    /** Lote de una entrada: si no existe, se crea. */
    lotCode: optionalText(80),
    expiresAt: optionalDate,
    /** Euros por unidad de una entrada. Vacío: entra al coste medio que ya tiene el artículo. */
    unitCost: unitPriceInput.optional(),
  })
  .superRefine((m, ctx) => {
    const need = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (m.quantity === null || (m.kind !== 'ajuste' && !m.quantity)) need('quantity', 'Escribe la cantidad');
    if (m.kind === 'ajuste' && !m.reason) need('reason', 'Explica por qué cambia');
  })
  .transform((m) =>
    m.kind === 'entrada' ? { ...m, lotId: null } : { ...m, lotCode: null, expiresAt: null, unitCost: null },
  );
export type MovementInput = z.infer<typeof movementInput>;

export const lotInput = z.object({
  code: z.string().trim().min(1, 'Escribe el código').max(80, 'Es demasiado largo'),
  expiresAt: optionalDate,
  notes: optionalText(2000),
});
export type LotInput = z.infer<typeof lotInput>;

export const movementQuery = listQuery.extend({
  itemId: z.uuid().optional(),
  lotId: z.uuid().optional(),
  /** Lo que entró de una cosecha o gastó una labor. */
  activityId: z.uuid().optional(),
  kind: z.enum(MOVEMENT_KINDS).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export type MovementQuery = z.infer<typeof movementQuery>;

export const lotQuery = listQuery.extend({
  itemId: z.uuid().optional(),
  /** Cosecha de la que vienen. */
  activityId: z.uuid().optional(),
  /** `stock`: solo los que tienen existencias. */
  state: z.enum(['stock', 'all']).default('stock'),
});
export type LotQuery = z.infer<typeof lotQuery>;

export const stockFiguresQuery = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  itemId: z.uuid().optional(),
  lotId: z.uuid().optional(),
});
export type StockFiguresQuery = z.infer<typeof stockFiguresQuery>;

/** Sin mínimo no hay aviso, aunque no quede nada. */
export const isLow = (item: Pick<StockView, 'quantity' | 'min'>) => item.quantity < item.min;

export const sameUnit = (a: string | null, b: string | null) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

export interface ItemView extends StockView {
  /** Lo que esperan los pedidos confirmados. Está dentro de `quantity`, pero no se puede gastar. */
  reserved: number;
  category: ItemCategory;
  /** Coste medio de lo que hay. `null` si no se conoce o si quien consulta no lleva el almacén. */
  unitCost: number | null;
  cropId: string | null;
  crop: string | null;
  design: GoodsDesign | null;
  trackLots: boolean;
  notes: string | null;
  archived: boolean;
  /** Con movimientos, pedidos o compras: no se puede borrar ni cambiar su unidad. */
  used: boolean;
  /** Lotes con existencias; primero los que antes caducan. */
  lots: { id: string; code: string; quantity: number; reserved: number; expiresAt: string | null }[];
}

export interface MovementView {
  id: string;
  date: string;
  kind: MovementKind;
  itemId: string;
  item: string;
  unit: string;
  lotId: string | null;
  lot: string | null;
  /** Con signo: lo que suma o resta. */
  delta: number;
  reason: string;
  /** Parcela de la labor o cosecha de la que viene. */
  plotName: string | null;
  /** `null` si no es una venta o si quien consulta no puede verlas. */
  customer: string | null;
  /** Pedido del que es entrega o devolución, para quien puede ver las ventas. */
  orderId: string | null;
  /** Compra de la que es entrada y su proveedor, para quien lleva los costes. */
  purchaseId: string | null;
  supplier: string | null;
  /** Euros por unidad a los que se movió, para quien lleva el almacén. */
  unitCost: number | null;
  author: string | null;
  /** Es la anulación de otro. */
  reversal: boolean;
  /** Ya se ha anulado. */
  reversed: boolean;
  /** Quien consulta puede anularlo desde aquí. */
  reversible: boolean;
}

/** Por qué se movió: entró, se vendió, se gastó en una labor o salió por otra cosa. */
export type StockFlow = 'in' | 'sale' | 'work' | 'other';

/** Lo movido en un mes de un artículo, sin lo anulado. */
export interface StockFigure {
  /** AAAA-MM. */
  month: string;
  flow: StockFlow;
  itemId: string;
  item: string;
  unit: string;
  category: ItemCategory;
  lotId: string | null;
  lot: string | null;
  /** Parcela de la cosecha que entró o de la labor que lo gastó. */
  plot: string | null;
  count: number;
  /** Sin signo. En las ventas puede ser negativa si ese mes se devolvió más de lo entregado. */
  quantity: number;
}

export interface LotView {
  id: string;
  code: string;
  itemId: string;
  item: string;
  category: ItemCategory;
  crop: string | null;
  /** El de su artículo. */
  design: GoodsDesign | null;
  unit: string;
  quantity: number;
  reserved: number;
  /** Total que ha entrado, sin contar lo anulado ni las devoluciones. */
  entered: number;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
  /** Cosechas de las que viene. */
  origins: { activityId: string; plotId: string; plotName: string; crop: string | null; date: string }[];
}
