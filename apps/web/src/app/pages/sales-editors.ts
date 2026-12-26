import { inject, Injectable } from '@angular/core';
import {
  type CustomerInput,
  customerInput,
  type CustomerView,
  type DeliveryInput,
  deliveryInput,
  isOverdue,
  type ItemView,
  lineCents,
  optionalNumber,
  type OrderDetail,
  type OrderInput,
  orderInput,
  type OrderPatch,
  orderPatch,
  type OrderView,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentInput,
  paymentInput,
  pendingCents,
  type ReturnInput,
  returnInput,
} from '@mowapp/shared';
import { fieldNumber, money, price, quantity, todayIso } from '../core/format';
import { Farm } from '../core/farm';
import { Records } from '../core/records';
import type { Option } from '../ui/form';
import type { FieldDef } from '../ui/form-dialog';
import { FormRows } from '../ui/form-rows';
import { Toasts } from '../ui/toasts';
import { add, Editors, type FreeItem, lotOptions, named, none, onlyFree, options } from './editors';

/** Líneas de un pedido. `product` es un artículo del almacén u `OTHER`. */
const lines = new FormRows('lines', ['product', 'lotId', 'plotId', 'description', 'quantity', 'unitPrice']);
type Line = ReturnType<typeof lines.read>[number];
const OTHER = 'otro';

const amount = optionalNumber(1_000_000, { decimals: 3 });
const euros = optionalNumber(1_000_000, { decimals: 4 });
/** Importe de una línea a medio escribir. */
const centsOf = (l: Line) => {
  const [n, unitPrice] = [amount.safeParse(l.quantity).data, euros.safeParse(l.unitPrice).data];
  return n && unitPrice ? lineCents(n, unitPrice) : 0;
};

/** Situación del cobro de un pedido, en pocas palabras. */
export function paymentState(o: OrderView): { text: string; warn: boolean } {
  const left = pendingCents(o);
  if (o.status === 'draft' || o.status === 'cancelled') return { text: '–', warn: false };
  if (left < 0) return { text: `A devolver ${money(-left)}`, warn: true };
  if (!left) return { text: o.totalCents ? 'Cobrado' : 'Nada que cobrar', warn: false };
  return isOverdue(o, todayIso())
    ? { text: `${money(left)}, vencido`, warn: true }
    : { text: money(left), warn: false };
}

/** Formularios de ventas. */
@Injectable({ providedIn: 'root' })
export class SalesEditors {
  private readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly farm = inject(Farm);

  private async post(path: string, data: unknown, done: string) {
    await this.records.send('POST', path, data);
    this.toasts.show(done);
  }

  customer(row?: CustomerView) {
    return this.editors.open<CustomerInput>(() => ({
      title: row ? 'Editar cliente' : 'Nuevo cliente',
      values: {
        name: row?.name ?? '',
        taxId: row?.taxId ?? '',
        phone: row?.phone ?? '',
        email: row?.email ?? '',
        address: row?.address ?? '',
        deliveryAddress: row?.deliveryAddress ?? '',
        notes: row?.notes ?? '',
      },
      fields: () => [
        { key: 'name', label: 'Nombre' },
        { key: 'taxId', label: 'NIF', half: true },
        { key: 'phone', label: 'Teléfono', half: true },
        { key: 'email', label: 'Correo' },
        { key: 'address', label: 'Dirección' },
        { key: 'deliveryAddress', label: 'Dirección de entrega', hint: 'Vacía: la misma.' },
        { key: 'notes', label: 'Notas', type: 'area' },
      ],
      schema: customerInput,
      save: (data) => this.editors.store('/customers', row?.id, data),
      ...(!row?.orders && this.editors.remover('/customers', row, row?.name ?? '')),
    }));
  }

  order(row?: OrderDetail, customerId = '') {
    return this.editors.open<OrderInput>(async () => {
      const [customers, items] = await Promise.all([
        this.records.get<CustomerView[]>('/customers'),
        this.records.get<ItemView[]>('/items'),
      ]);
      const products = this.products(items, row);
      const buyers = named(customers);
      if (row && !customers.some((c) => c.id === row.customerId))
        buyers.push({ value: row.customerId, label: `${row.customer} (archivado)` });
      const confirmed = row?.status === 'confirmed';
      const key = crypto.randomUUID();
      return {
        title: row ? `Editar pedido ${row.number}` : 'Nuevo pedido',
        values: lines.write(
          {
            customerId: row?.customerId ?? customerId,
            date: row?.date ?? todayIso(),
            dueAt: row?.dueAt ?? '',
            notes: row?.notes ?? '',
            confirm: false,
          },
          (row?.lines ?? []).map((l) => ({
            product: l.itemId ?? OTHER,
            lotId: l.lotId ?? '',
            plotId: l.plotId ?? '',
            description: l.description,
            quantity: fieldNumber(l.quantity),
            unitPrice: fieldNumber(l.unitPrice),
          })),
        ),
        change: (changed, v) => {
          const line = /^lines\.(\d+)\.product$/.exec(changed);
          if (!line) return v;
          const product = products.get(String(v[changed]));
          const lotId = product?.lots.length === 1 ? product.lots[0]!.id : '';
          const at = `lines.${line[1]}`;
          return lines.write(
            v,
            lines.read({ ...v, [`${at}.lotId`]: lotId, [`${at}.plotId`]: '', [`${at}.description`]: '' }),
          );
        },
        input: (v) => ({
          ...v,
          key,
          lines: lines.read(v).map(({ product, ...l }) => ({
            ...l,
            itemId: product === OTHER ? '' : product,
            description: product === OTHER ? l.description : '',
            plotId: products.get(product)?.trackLots ? '' : l.plotId,
          })),
        }),
        fields: (v) => {
          const written = lines.read(v);
          const total = written.reduce((sum, l) => sum + centsOf(l), 0);
          const list: FieldDef[] = [
            {
              key: 'customerId',
              label: 'Cliente',
              options: [none('Elige un cliente'), ...buyers],
              hint: buyers.length ? '' : 'Añade antes a quien compra en la pestaña Clientes.',
            },
            { key: 'date', label: 'Fecha', type: 'date', half: true },
            { key: 'dueAt', label: 'Cobrar antes del', type: 'date', half: true, hint: 'Opcional.' },
            ...this.lineFields(written, products, total, this.plots(row)),
            { key: 'notes', label: 'Notas', type: 'area', rows: 2 },
          ];
          if (!confirmed)
            list.push({
              key: 'confirm',
              label: 'Confirmar al guardar',
              type: 'check',
              hint: 'Reserva los productos para este pedido. Sin confirmar queda como borrador.',
            });
          return list;
        },
        schema: orderInput,
        save: (data: OrderInput) => this.editors.store('/orders', row?.id, data, 'PUT'),
      };
    });
  }

  /** Artículos que se pueden vender. Lo que ya reservaba este pedido vuelve a estar libre al corregirlo. */
  private products(items: ItemView[], row?: OrderDetail) {
    const rank = { cosecha: 0, material: 1, insumo: 2 };
    const sorted = [...items].sort((a, b) => rank[a.category] - rank[b.category]);
    const all = new Map<string, FreeItem>(sorted.map((i) => [i.id, onlyFree(i)]));
    for (const l of row?.lines ?? []) {
      if (!l.itemId) continue;
      const item = all.get(l.itemId) ?? {
        name: `${l.description} (archivado)`,
        unit: l.unit ?? '',
        trackLots: !!l.lotId,
        left: 0,
        reserved: 0,
        lots: [],
      };
      const own = row!.status === 'confirmed' ? l.quantity : 0;
      const lots = item.lots.map((x) => (x.id === l.lotId ? { ...x, quantity: add(x.quantity, own) } : x));
      if (l.lotId && !lots.some((x) => x.id === l.lotId))
        lots.push({ id: l.lotId, code: l.lot ?? '', quantity: own, reserved: 0, expiresAt: null });
      const reserved = Math.max(0, add(item.reserved, -own));
      all.set(l.itemId, { ...item, lots, reserved, left: add(item.left, own) });
    }
    return all;
  }

  /** Las parcelas que se pueden elegir, con las que ya tenía el pedido aunque se hayan archivado. */
  private plots(row?: OrderDetail) {
    const list = named(this.farm.plots());
    for (const l of row?.lines ?? [])
      if (l.plotId && !list.some((p) => p.value === l.plotId))
        list.push({ value: l.plotId, label: `${l.plot} (archivada)` });
    return [none('Sin indicar'), ...list];
  }

  private lineFields(
    written: Line[],
    products: Map<string, FreeItem>,
    total: number,
    plots: Option[],
  ): FieldDef[] {
    const choices = [
      ...[...products].map(([value, p]) => ({ value, label: p.name })),
      { value: OTHER, label: 'Otro concepto (sin almacén)' },
    ];
    const list = written.flatMap((line, i): FieldDef[] => {
      const product = products.get(line.product);
      const lot = product?.lots.find((l) => l.id === line.lotId);
      const n = i ? ` ${i + 1}` : '';
      const at = `lines.${i}`;
      const cents = centsOf(line);
      return [
        {
          key: `${at}.product`,
          label: `Producto${n}`,
          options: [none('Quitar del pedido'), ...choices],
        },
        ...(product
          ? []
          : [{ key: `${at}.description`, label: `Concepto${n}`, hint: 'Por ejemplo, el reparto.' }]),
        ...(product?.trackLots
          ? [{ key: `${at}.lotId`, label: `Lote${n}`, options: lotOptions(product.lots, product.unit) }]
          : [
              {
                key: `${at}.plotId`,
                label: `Parcela${n}`,
                options: plots,
                hint: 'Para sumar la venta al resultado de su parcela.',
              },
            ]),
        {
          key: `${at}.quantity`,
          label: product ? `Cantidad${n} (${product.unit})` : `Cantidad${n}`,
          type: 'decimal',
          half: true,
          hint: product
            ? `Hay ${quantity(lot ? lot.quantity : product.left, product.unit)}${product.reserved ? ' libres' : ''}.`
            : '',
        },
        {
          key: `${at}.unitPrice`,
          label: product ? `Precio por ${product.unit}${n} (€)` : `Precio${n} (€)`,
          type: 'decimal',
          half: true,
          hint: cents ? `Importe: ${money(cents)}` : '',
        },
      ];
    });
    return [
      ...list,
      {
        key: `lines.${written.length}.product`,
        label: written.length ? 'Otro producto' : 'Producto',
        options: [none(written.length ? 'Ninguno' : 'Elige un producto'), ...choices],
        hint: written.length ? `Total del pedido: ${money(total)}` : '',
      },
    ];
  }

  /** Con el pedido entregado solo cambian el vencimiento, las notas y la parcela de lo vendido sin lote. */
  terms(row: OrderDetail) {
    const loose = row.lines.filter((l) => !l.lotId);
    const field = (i: number) => `plots.${i}.plotId`;
    return this.editors.open<OrderPatch>(() => ({
      title: `Editar pedido ${row.number}`,
      values: {
        dueAt: row.dueAt ?? '',
        notes: row.notes ?? '',
        ...Object.fromEntries(loose.map((l, i) => [field(i), l.plotId ?? ''])),
      },
      input: (v) => ({
        dueAt: v['dueAt'],
        notes: v['notes'],
        plots: loose.map((l, i) => ({ lineId: l.id, plotId: v[field(i)] })),
      }),
      fields: () => [
        {
          key: 'dueAt',
          label: 'Cobrar antes del',
          type: 'date',
          hint: 'Para cambiar los productos, deshaz antes la entrega.',
        },
        ...loose.map((l, i): FieldDef => ({
          key: field(i),
          label: `Parcela de ${l.description}`,
          options: this.plots(row),
          hint: i ? '' : 'Para sumar la venta al resultado de su parcela.',
        })),
        { key: 'notes', label: 'Notas', type: 'area' },
      ],
      schema: orderPatch,
      save: (data) => this.editors.store('/orders', row.id, data),
    }));
  }

  deliver(row: OrderDetail) {
    return this.editors.open<DeliveryInput>(() => ({
      title: `Entregar pedido ${row.number}`,
      action: 'Marcar como entregado',
      values: { date: todayIso() },
      fields: () => [
        {
          key: 'date',
          label: 'Fecha de entrega',
          type: 'date',
          hint: 'Los productos salen del almacén.',
        },
      ],
      schema: deliveryInput,
      save: (data) => this.post(`/orders/${row.id}/deliver`, data, 'Pedido entregado'),
    }));
  }

  /** Cobro o, si se ha devuelto algo ya pagado, dinero que se le devuelve al cliente. */
  payment(row: OrderDetail) {
    const left = pendingCents(row);
    const refund = left < 0;
    const key = crypto.randomUUID();
    return this.editors.open<PaymentInput>(() => ({
      title: refund ? 'Anotar dinero devuelto' : 'Anotar cobro',
      values: {
        amount: fieldNumber(Math.abs(left) / 100),
        date: todayIso(),
        method: 'transferencia',
        notes: '',
        refund,
      },
      fields: () => [
        {
          key: 'amount',
          label: 'Importe (€)',
          type: 'decimal',
          half: true,
          hint: `${refund ? 'Hay que devolver' : 'Faltan'} ${price(Math.abs(left) / 100)}.`,
        },
        { key: 'date', label: 'Fecha', type: 'date', half: true },
        { key: 'method', label: 'Forma de pago', options: options(PAYMENT_METHODS, PAYMENT_METHOD_LABELS) },
        { key: 'notes', label: 'Notas' },
      ],
      input: (v) => ({ ...v, key }),
      schema: paymentInput,
      save: (data) =>
        this.post(`/orders/${row.id}/payments`, data, refund ? 'Devolución anotada' : 'Cobro anotado'),
    }));
  }

  giveBack(row: OrderDetail) {
    const left = row.lines
      .map((l) => ({ ...l, left: add(l.quantity, -l.returned) }))
      .filter((l) => l.left > 0);
    const key = crypto.randomUUID();
    const field = (i: number) => `lines.${i}.quantity`;
    return this.editors.open<ReturnInput>(() => ({
      title: `Devolución del pedido ${row.number}`,
      action: 'Anotar devolución',
      values: {
        ...Object.fromEntries(left.map((_, i) => [field(i), ''])),
        all: false,
        date: todayIso(),
        reason: '',
      },
      change: (changed, v) =>
        changed === 'all'
          ? {
              ...v,
              ...Object.fromEntries(left.map((l, i) => [field(i), v['all'] ? fieldNumber(l.left) : ''])),
            }
          : v,
      fields: () => [
        { key: 'all', label: 'Lo devuelve todo', type: 'check', hint: '' },
        ...left.map((l, i): FieldDef => ({
          key: field(i),
          label: [l.description, l.lot && `lote ${l.lot}`].filter(Boolean).join(', '),
          type: 'decimal',
          half: true,
          hint: `Tiene ${l.unit ? quantity(l.left, l.unit) : quantity(l.left, '').trim()}.`,
        })),
        { key: 'date', label: 'Fecha', type: 'date', half: true },
        {
          key: 'reason',
          label: 'Motivo',
          suggestions: ['No lo quiere', 'Mal estado', 'Error en el pedido'],
          hint: 'Lo devuelto vuelve al almacén. Si no se aprovecha, anota después una salida.',
        },
      ],
      input: (v) => ({
        key,
        date: v['date'],
        reason: v['reason'],
        lines: left.map((l, i) => ({ lineId: l.id, quantity: v[field(i)] })),
      }),
      schema: returnInput,
      save: (data) => this.post(`/orders/${row.id}/returns`, data, 'Devolución anotada'),
    }));
  }
}
