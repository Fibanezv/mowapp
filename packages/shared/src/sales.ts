import { z } from 'zod';
import { ORDER_STATUSES, type OrderStatus, PAYMENT_METHODS, type PaymentMethod } from './catalog.js';
import { listQuery } from './contracts.js';
import {
  nameInput,
  optionalDate,
  optionalId,
  optionalNumber,
  optionalText,
  pastDate,
  requiredId,
} from './inputs.js';
import { someQuantity, stockQuantity } from './stock.js';

/* Ventas: clientes, pedidos, devoluciones y cobros. Los importes van en céntimos. */

/** Tope de un pedido: veinte millones de euros. */
export const MAX_ORDER_CENTS = 2_000_000_000;

/** Importe exacto de una cantidad (tres decimales) a un precio en euros (cuatro), redondeado al céntimo. */
export const lineCents = (quantity: number, unitPrice: number) =>
  Number((BigInt(Math.round(quantity * 1000)) * BigInt(Math.round(unitPrice * 10_000)) + 50_000n) / 100_000n);
export const orderCents = (lines: { quantity: number; unitPrice: number }[]) =>
  lines.reduce((sum, l) => sum + lineCents(l.quantity, l.unitPrice), 0);

const optionalEmail = z
  .union(
    [
      z.literal(''),
      z.null(),
      z.string().trim().toLowerCase().max(254).pipe(z.email('Escribe un correo válido')),
    ],
    {
      error: 'Escribe un correo válido',
    },
  )
  .transform((v) => v || null);

export const customerInput = z.object({
  name: nameInput,
  taxId: optionalText(20),
  email: optionalEmail,
  phone: optionalText(40),
  /** Fiscal. */
  address: optionalText(200),
  /** Vacía si es la misma. */
  deliveryAddress: optionalText(200),
  notes: optionalText(2000),
});
export type CustomerInput = z.infer<typeof customerInput>;

/** La crea el formulario al abrirse: reintentar con la misma no repite la operación. */
const operationKey = z.uuid('Vuelve a abrir el formulario');

export const orderLineInput = z
  .object({
    /** Sin artículo es un concepto suelto, como el reparto. */
    itemId: optionalId,
    /** Puede faltar en un borrador. Para confirmar hace falta si el artículo lleva lotes. */
    lotId: optionalId,
    description: optionalText(200),
    quantity: someQuantity,
    /** Euros por unidad. */
    unitPrice: optionalNumber(1_000_000, { decimals: 4 }).transform((n, ctx): number => {
      if (n !== null) return n;
      ctx.addIssue({ code: 'custom', message: 'Escribe el precio' });
      return z.NEVER;
    }),
  })
  .refine((l) => l.itemId || l.description, { path: ['description'], message: 'Escribe qué es' });
export type OrderLineInput = z.infer<typeof orderLineInput>;

export const orderInput = z
  .object({
    key: operationKey,
    customerId: requiredId,
    date: pastDate,
    /** Vencimiento del cobro. */
    dueAt: optionalDate,
    notes: optionalText(2000),
    lines: z.array(orderLineInput).min(1, 'Añade al menos un producto').max(50, 'Son demasiadas líneas'),
    /** Confirmarlo al guardar, si es un borrador. */
    confirm: z.boolean(),
  })
  .refine((o) => !o.dueAt || o.dueAt >= o.date, {
    path: ['dueAt'],
    message: 'No puede ser anterior al pedido',
  })
  .refine((o) => orderCents(o.lines) <= MAX_ORDER_CENTS, {
    path: ['lines'],
    message: 'El importe es demasiado grande',
  });
export type OrderInput = z.infer<typeof orderInput>;

/** Lo que se puede cambiar cuando ya se ha entregado. */
export const orderPatch = z.object({ dueAt: optionalDate, notes: optionalText(2000) });
export type OrderPatch = z.infer<typeof orderPatch>;

export const deliveryInput = z.object({ date: pastDate });
export type DeliveryInput = z.infer<typeof deliveryInput>;

export const returnInput = z
  .object({
    key: operationKey,
    date: pastDate,
    reason: optionalText(160),
    /** Una por línea del pedido. Vacía: de esa no se devuelve nada. */
    lines: z.array(z.object({ lineId: z.uuid(), quantity: stockQuantity })).max(50),
  })
  .refine((r) => r.lines.some((l) => l.quantity), {
    path: ['lines', 0, 'quantity'],
    message: 'Escribe cuánto se devuelve',
  });
export type ReturnInput = z.infer<typeof returnInput>;

export const paymentInput = z.object({
  key: operationKey,
  amount: optionalNumber(MAX_ORDER_CENTS / 100).transform((n, ctx): number => {
    if (n) return n;
    ctx.addIssue({ code: 'custom', message: 'Escribe el importe' });
    return z.NEVER;
  }),
  method: z.enum(PAYMENT_METHODS),
  date: pastDate,
  notes: optionalText(200),
  /** Dinero que se devuelve al cliente. */
  refund: z.boolean(),
});
export type PaymentInput = z.infer<typeof paymentInput>;

export const orderQuery = listQuery.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  customerId: z.uuid().optional(),
  /** `pending`: falta algo por cobrar. `overdue`: además, ya ha vencido. */
  payment: z.enum(['pending', 'overdue']).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['date', '-date', 'due', '-due', 'total', '-total']).default('-date'),
});
export type OrderQuery = z.infer<typeof orderQuery>;

export interface CustomerView {
  id: string;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  archived: boolean;
  /** Pedidos de cualquier estado: con alguno no se puede borrar. */
  orders: number;
  /** De los pedidos confirmados y entregados, sin lo devuelto. */
  soldCents: number;
  paidCents: number;
}

export interface OrderView {
  id: string;
  number: number;
  customerId: string;
  customer: string;
  status: OrderStatus;
  date: string;
  dueAt: string | null;
  deliveredAt: string | null;
  /** Lo que hay que cobrar: ya sin lo devuelto. */
  totalCents: number;
  returnedCents: number;
  /** Puede pasar del total si se ha devuelto algo ya cobrado. */
  paidCents: number;
}

export interface OrderLineView {
  id: string;
  itemId: string | null;
  lotId: string | null;
  lot: string | null;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  totalCents: number;
  /** Devuelto, sin contar lo anulado. */
  returned: number;
}

export interface PaymentView {
  id: string;
  /** Negativo si es dinero devuelto al cliente. */
  amountCents: number;
  method: PaymentMethod;
  date: string;
  notes: string | null;
  author: string | null;
  cancelled: boolean;
}

export interface ReturnView {
  id: string;
  date: string;
  reason: string | null;
  author: string | null;
  amountCents: number;
  cancelled: boolean;
  lines: { description: string; quantity: number; unit: string | null }[];
}

export interface OrderDetail extends OrderView {
  notes: string | null;
  author: string | null;
  deliveryAddress: string | null;
  lines: OrderLineView[];
  returns: ReturnView[];
  payments: PaymentView[];
}

/** Lo que falta por cobrar. Negativo: hay que devolver dinero al cliente. */
export const pendingCents = (o: Pick<OrderView, 'status' | 'totalCents' | 'paidCents'>) =>
  o.status === 'confirmed' || o.status === 'delivered' ? o.totalCents - o.paidCents : 0;
export const isOverdue = (
  o: Pick<OrderView, 'status' | 'totalCents' | 'paidCents' | 'dueAt'>,
  today: string,
) => !!o.dueAt && o.dueAt < today && pendingCents(o) > 0;
