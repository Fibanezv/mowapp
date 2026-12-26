import { z } from 'zod';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  PURCHASE_STATUSES,
  type PurchaseStatus,
} from './catalog.js';
import { farmFilter, listQuery } from './contracts.js';
import {
  nameInput,
  operationKey,
  optionalDate,
  optionalEmail,
  optionalId,
  optionalText,
  pastDate,
  requiredAmount,
  requiredId,
  requiredPrice,
} from './inputs.js';
import { MAX_ORDER_CENTS, orderCents } from './sales.js';
import { someQuantity } from './stock.js';

/* Compras y costes: proveedores, compras, gastos y resumen. Los importes van en céntimos. */

export const supplierInput = z.object({
  name: nameInput,
  taxId: optionalText(20),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(200),
  notes: optionalText(2000),
});
export type SupplierInput = z.infer<typeof supplierInput>;

export const purchaseLineInput = z
  .object({
    /** Sin artículo es un concepto suelto, como los portes: no entra en el almacén. */
    itemId: optionalId,
    description: optionalText(200),
    quantity: someQuantity,
    /** Euros por unidad. */
    unitPrice: requiredPrice,
    /** Puede faltar hasta que se recibe. */
    lotCode: optionalText(80),
    expiresAt: optionalDate,
  })
  .refine((l) => l.itemId || l.description, { path: ['description'], message: 'Escribe qué es' });
export type PurchaseLineInput = z.infer<typeof purchaseLineInput>;

export const purchaseInput = z
  .object({
    key: operationKey,
    supplierId: requiredId,
    date: pastDate,
    /** Número de factura o albarán del proveedor. */
    reference: optionalText(60),
    notes: optionalText(2000),
    lines: z.array(purchaseLineInput).min(1, 'Añade al menos un artículo').max(50, 'Son demasiadas líneas'),
    /** Meterla en el almacén al guardar, con la fecha de la compra. */
    receive: z.boolean(),
  })
  .refine((p) => orderCents(p.lines) <= MAX_ORDER_CENTS, {
    path: ['lines'],
    message: 'El importe es demasiado grande',
  });
export type PurchaseInput = z.infer<typeof purchaseInput>;

/** Lotes de los productos que los llevan. Lo que no se indica queda como estaba en la compra. */
export const receiptInput = z.object({
  date: pastDate,
  lines: z.array(z.object({ lineId: z.uuid(), lotCode: optionalText(80), expiresAt: optionalDate })).max(50),
});
export type ReceiptInput = z.infer<typeof receiptInput>;

/** Lo que se puede corregir de una compra recibida. Las cantidades no: ya están en el almacén. */
export const purchasePatch = z.object({
  supplierId: requiredId,
  date: pastDate,
  reference: optionalText(60),
  notes: optionalText(2000),
  lines: z.array(z.object({ lineId: z.uuid(), unitPrice: requiredPrice })).max(50),
});
export type PurchasePatch = z.infer<typeof purchasePatch>;

export const purchaseQuery = listQuery.extend({
  status: z.enum(PURCHASE_STATUSES).optional(),
  supplierId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['date', '-date', 'total', '-total']).default('-date'),
});
export type PurchaseQuery = z.infer<typeof purchaseQuery>;

export const expenseInput = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  concept: optionalText(200),
  date: pastDate,
  /** Euros. */
  amount: requiredAmount(MAX_ORDER_CENTS / 100),
  supplierId: optionalId,
  /** Sin parcela es un gasto general. */
  plotId: optionalId,
  plantingId: optionalId,
  notes: optionalText(2000),
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export const expenseQuery = listQuery.extend({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  /** `none`: los que no son de ninguna parcela. */
  plotId: z.union([z.uuid(), z.literal('none')]).optional(),
  farmId: farmFilter,
  cropId: z.uuid().optional(),
  supplierId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['date', '-date', 'amount', '-amount']).default('-date'),
});
export type ExpenseQuery = z.infer<typeof expenseQuery>;

export interface SupplierView {
  id: string;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  archived: boolean;
  /** Con alguna compra o gasto no se puede borrar. */
  purchases: number;
  expenses: number;
  /** Compras recibidas. */
  boughtCents: number;
  spentCents: number;
}

/** Compras recibidas y gastos de un proveedor en un mes. */
export interface SupplyFigure {
  /** AAAA-MM */
  month: string;
  supplierId: string;
  supplier: string;
  purchases: number;
  boughtCents: number;
  expenses: number;
  spentCents: number;
}
/** Un artículo comprado o un tipo de gasto. */
export interface SuppliedFigure {
  month: string;
  supplierId: string;
  kind: 'compra' | 'gasto';
  itemId: string | null;
  name: string;
  /** `null` en los gastos y en los conceptos sueltos. */
  unit: string | null;
  quantity: number;
  cents: number;
}
export interface SupplierFigures {
  months: SupplyFigure[];
  things: SuppliedFigure[];
}

export interface PurchaseView {
  id: string;
  supplierId: string;
  supplier: string;
  status: PurchaseStatus;
  date: string;
  receivedAt: string | null;
  reference: string | null;
  totalCents: number;
}

export interface PurchaseLineView {
  id: string;
  itemId: string | null;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  totalCents: number;
  /** El artículo se lleva por lotes: hace falta un código para recibirlo. */
  trackLots: boolean;
  lotCode: string | null;
  expiresAt: string | null;
  /** Lote en el que ha entrado. */
  lotId: string | null;
}

export interface PurchaseDetail extends PurchaseView {
  notes: string | null;
  author: string | null;
  lines: PurchaseLineView[];
}

export interface ExpenseView {
  id: string;
  category: ExpenseCategory;
  concept: string | null;
  date: string;
  amountCents: number;
  supplierId: string | null;
  supplier: string | null;
  plotId: string | null;
  plotName: string | null;
  plantingId: string | null;
  crop: string | null;
  notes: string | null;
  author: string | null;
  /** De una campaña cerrada: no se puede cambiar. */
  locked: boolean;
}

interface CostCents {
  labourCents: number;
  inputsCents: number;
  expensesCents: number;
}
/** Lo gastado en una parcela con un cultivo. */
export interface CostRow extends CostCents {
  plotId: string;
  plotName: string;
  farmId: string | null;
  farmName: string | null;
  areaHa: number | null;
  /** `null`: no se indicó el cultivo. */
  cropId: string | null;
  crop: string | null;
}
/** `compras`: conceptos de una compra que no entran en el almacén. `almacen`: salidas sin labor y lo que falta al corregir existencias. */
export type GeneralCost = ExpenseCategory | 'compras' | 'almacen';

export interface CostSummary {
  rows: CostRow[];
  /** Lo que no es de ninguna parcela. */
  general: { kind: GeneralCost; cents: number }[];
  /** Lo que no se ha podido valorar: el total real es mayor. */
  missing: { activities: number; items: { id: string; name: string }[] };
}

export const costTotal = (c: CostCents) => c.labourCents + c.inputsCents + c.expensesCents;
