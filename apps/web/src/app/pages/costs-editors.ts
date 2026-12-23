import { inject, Injectable } from '@angular/core';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseInput,
  expenseInput,
  type ExpenseView,
  type ItemView,
  lineCents,
  optionalNumber,
  type PlantingView,
  type PurchaseDetail,
  type PurchaseInput,
  purchaseInput,
  type PurchasePatch,
  purchasePatch,
  type ReceiptInput,
  receiptInput,
  type SupplierInput,
  supplierInput,
  type SupplierView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { fieldNumber, money, price, quantity, todayIso } from '../core/format';
import { Records } from '../core/records';
import type { FieldDef } from '../ui/form-dialog';
import { FormRows } from '../ui/form-rows';
import { Toasts } from '../ui/toasts';
import { Editors, named, newLotCode, none, options } from './editors';

/** Líneas de una compra. `product` es un artículo del almacén u `OTHER`. */
const lines = new FormRows('lines', [
  'product',
  'description',
  'quantity',
  'unitPrice',
  'lotCode',
  'expiresAt',
]);
type Line = ReturnType<typeof lines.read>[number];
type Product = Pick<ItemView, 'name' | 'unit' | 'trackLots' | 'unitCost' | 'lots'>;
const OTHER = 'otro';

const amount = optionalNumber(1_000_000, { decimals: 3 });
const euros = optionalNumber(1_000_000, { decimals: 4 });
/** Importe de una línea a medio escribir. */
const centsOf = (l: Line) => {
  const [n, unitPrice] = [amount.safeParse(l.quantity).data, euros.safeParse(l.unitPrice).data];
  return n && unitPrice ? lineCents(n, unitPrice) : 0;
};

/** Formularios de proveedores, compras y gastos. */
@Injectable({ providedIn: 'root' })
export class CostsEditors {
  private readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly farm = inject(Farm);

  supplier(row?: SupplierView) {
    return this.editors.open<SupplierInput>(() => ({
      title: row ? 'Editar proveedor' : 'Nuevo proveedor',
      values: {
        name: row?.name ?? '',
        taxId: row?.taxId ?? '',
        phone: row?.phone ?? '',
        email: row?.email ?? '',
        address: row?.address ?? '',
        notes: row?.notes ?? '',
      },
      fields: () => [
        { key: 'name', label: 'Nombre' },
        { key: 'taxId', label: 'NIF', half: true },
        { key: 'phone', label: 'Teléfono', half: true },
        { key: 'email', label: 'Correo' },
        { key: 'address', label: 'Dirección' },
        { key: 'notes', label: 'Notas', type: 'area' },
      ],
      schema: supplierInput,
      save: (data) => this.editors.store('/suppliers', row?.id, data),
      ...(!row?.purchases && !row?.expenses && this.editors.remover('/suppliers', row, row?.name ?? '')),
    }));
  }

  /** Compra nueva o por recibir. */
  purchase(row?: PurchaseDetail, supplierId = '') {
    return this.editors.open<PurchaseInput>(async () => {
      const [suppliers, items] = await Promise.all([
        this.suppliers(row),
        this.records.get<ItemView[]>('/items'),
      ]);
      const products = this.products(items, row);
      const key = crypto.randomUUID();
      return {
        title: row ? 'Editar compra' : 'Nueva compra',
        values: lines.write(
          {
            supplierId: row?.supplierId ?? supplierId,
            date: row?.date ?? todayIso(),
            reference: row?.reference ?? '',
            notes: row?.notes ?? '',
            receive: !row,
          },
          (row?.lines ?? []).map((l) => ({
            product: l.itemId ?? OTHER,
            description: l.description,
            quantity: fieldNumber(l.quantity),
            unitPrice: fieldNumber(l.unitPrice),
            lotCode: l.lotCode ?? '',
            expiresAt: l.expiresAt ?? '',
          })),
        ),
        change: (changed, v) => {
          const line = /^lines\.(\d+)\.product$/.exec(changed);
          if (!line) return v;
          const product = products.get(String(v[changed]));
          const at = `lines.${line[1]}`;
          const lotCode = product?.trackLots ? newLotCode(product.lots, String(v['date'])) : '';
          return lines.write(
            v,
            lines.read({
              ...v,
              [`${at}.lotCode`]: lotCode,
              [`${at}.description`]: '',
              [`${at}.expiresAt`]: '',
            }),
          );
        },
        input: (v) => ({
          ...v,
          key,
          lines: lines.read(v).map(({ product, ...l }) => ({
            ...l,
            itemId: product === OTHER ? '' : product,
            description: product === OTHER ? l.description : '',
          })),
        }),
        fields: (v) => {
          const written = lines.read(v);
          return [
            {
              key: 'supplierId',
              label: 'Proveedor',
              options: [none('Elige un proveedor'), ...suppliers],
              hint: suppliers.length ? '' : 'Añade antes a quien te vende en la pestaña Proveedores.',
            },
            { key: 'date', label: 'Fecha', type: 'date', half: true },
            { key: 'reference', label: 'Factura o albarán', half: true, hint: 'Opcional.' },
            ...this.lineFields(written, products),
            { key: 'notes', label: 'Notas', type: 'area', rows: 2 },
            {
              key: 'receive',
              label: 'Ya la he recibido',
              type: 'check',
              hint: 'Los productos entran en el almacén. Sin marcar queda por recibir.',
            },
          ];
        },
        schema: purchaseInput,
        save: (data: PurchaseInput) => this.editors.store('/purchases', row?.id, data, 'PUT'),
      };
    });
  }

  private products(items: ItemView[], row?: PurchaseDetail) {
    const rank = { insumo: 0, material: 1, cosecha: 2 };
    const all = new Map<string, Product>(
      [...items].sort((a, b) => rank[a.category] - rank[b.category]).map((i) => [i.id, i]),
    );
    for (const l of row?.lines ?? [])
      if (l.itemId && !all.has(l.itemId))
        all.set(l.itemId, {
          name: `${l.description} (archivado)`,
          unit: l.unit ?? '',
          trackLots: l.trackLots,
          unitCost: null,
          lots: [],
        });
    return all;
  }

  private lineFields(written: Line[], products: Map<string, Product>): FieldDef[] {
    const choices = [
      ...[...products].map(([value, p]) => ({ value, label: p.name })),
      { value: OTHER, label: 'Otro concepto (sin almacén)' },
    ];
    const list = written.flatMap((line, i): FieldDef[] => {
      const product = products.get(line.product);
      const n = i ? ` ${i + 1}` : '';
      const at = `lines.${i}`;
      const cents = centsOf(line);
      const before =
        product && product.unitCost !== null ? `Coste medio de ahora: ${price(product.unitCost)}. ` : '';
      return [
        {
          key: `${at}.product`,
          label: `Producto${n}`,
          options: [none('Quitar de la compra'), ...choices],
        },
        ...(product
          ? []
          : [{ key: `${at}.description`, label: `Concepto${n}`, hint: 'Por ejemplo, los portes.' }]),
        {
          key: `${at}.quantity`,
          label: product ? `Cantidad${n} (${product.unit})` : `Cantidad${n}`,
          type: 'decimal',
          half: true,
        },
        {
          key: `${at}.unitPrice`,
          label: product ? `Precio por ${product.unit}${n} (€)` : `Precio${n} (€)`,
          type: 'decimal',
          half: true,
          hint: `${before}${cents ? `Importe: ${money(cents)}` : ''}`.trim(),
        },
        ...(product?.trackLots ? this.lotFields(at, n) : []),
      ];
    });
    const total = written.reduce((sum, l) => sum + centsOf(l), 0);
    return [
      ...list,
      {
        key: `lines.${written.length}.product`,
        label: written.length ? 'Otro producto' : 'Producto',
        options: [none(written.length ? 'Ninguno' : 'Elige un producto'), ...choices],
        hint: written.length
          ? `Total de la compra: ${money(total)}`
          : 'Los artículos nuevos se crean en Almacén.',
      },
    ];
  }
  private lotFields(at: string, n: string): FieldDef[] {
    return [
      { key: `${at}.lotCode`, label: `Lote${n}`, half: true, hint: 'Si ya existe, se suma a ese lote.' },
      {
        key: `${at}.expiresAt`,
        label: `Caduca el${n && ` (${n.trim()})`}`,
        type: 'date',
        half: true,
        hint: 'Opcional.',
      },
    ];
  }

  receive(row: PurchaseDetail) {
    return this.editors.open<ReceiptInput>(async () => {
      const items = row.lines.some((l) => l.trackLots) ? await this.records.get<ItemView[]>('/items') : [];
      const lotsOf = (id: string | null) => items.find((i) => i.id === id)?.lots ?? [];
      return {
        title: 'Recibir compra',
        action: 'Meter en el almacén',
        values: {
          date: todayIso(),
          ...Object.fromEntries(
            row.lines.flatMap((l, i) => [
              [
                `lines.${i}.lotCode`,
                l.lotCode ?? (l.trackLots ? newLotCode(lotsOf(l.itemId), todayIso()) : ''),
              ],
              [`lines.${i}.expiresAt`, l.expiresAt ?? ''],
            ]),
          ),
        },
        fields: () => [
          {
            key: 'date',
            label: 'Fecha de entrada',
            type: 'date',
            hint: 'Los productos entran en el almacén con el precio de esta compra.',
          },
          ...row.lines.flatMap((l, i): FieldDef[] =>
            l.trackLots
              ? [
                  {
                    key: `lines.${i}.lotCode`,
                    label: `Lote de ${l.description}`,
                    half: true,
                    hint: `${quantity(l.quantity, l.unit ?? '')}. Si ya existe, se suma a ese lote.`,
                  },
                  {
                    key: `lines.${i}.expiresAt`,
                    label: 'Caduca el',
                    type: 'date',
                    half: true,
                    hint: 'Opcional.',
                  },
                ]
              : [],
          ),
        ],
        input: (v) => ({
          date: v['date'],
          lines: row.lines.map((l, i) => ({
            lineId: l.id,
            lotCode: v[`lines.${i}.lotCode`],
            expiresAt: v[`lines.${i}.expiresAt`],
          })),
        }),
        schema: receiptInput,
        save: async (data: ReceiptInput) => {
          await this.records.send('POST', `/purchases/${row.id}/receive`, data);
          this.toasts.show('Compra recibida');
        },
      };
    });
  }

  /** Con la compra recibida se corrigen los precios y los datos, no las cantidades. */
  correct(row: PurchaseDetail) {
    return this.editors.open<PurchasePatch>(async () => {
      const suppliers = await this.suppliers(row);
      return {
        title: 'Editar compra',
        values: {
          supplierId: row.supplierId,
          date: row.date,
          reference: row.reference ?? '',
          notes: row.notes ?? '',
          ...Object.fromEntries(row.lines.map((l, i) => [`lines.${i}.unitPrice`, fieldNumber(l.unitPrice)])),
        },
        fields: () => [
          { key: 'supplierId', label: 'Proveedor', options: suppliers },
          { key: 'date', label: 'Fecha', type: 'date', half: true },
          { key: 'reference', label: 'Factura o albarán', half: true, hint: 'Opcional.' },
          ...row.lines.map((l, i): FieldDef => ({
            key: `lines.${i}.unitPrice`,
            label: `${l.description}, precio${l.unit ? ` por ${l.unit}` : ''} (€)`,
            type: 'decimal',
            hint: i ? '' : 'Cambia el coste medio de lo que queda; lo ya gastado conserva el suyo.',
          })),
          {
            key: 'notes',
            label: 'Notas',
            type: 'area',
            hint: 'Para cambiar los productos o las cantidades, deshaz antes la recepción.',
          },
        ],
        input: (v) => ({
          ...v,
          lines: row.lines.map((l, i) => ({ lineId: l.id, unitPrice: v[`lines.${i}.unitPrice`] })),
        }),
        schema: purchasePatch,
        save: (data: PurchasePatch) => this.editors.store('/purchases', row.id, data),
      };
    });
  }

  expense(row?: ExpenseView, supplierId = '') {
    return this.editors.open<ExpenseInput>(async () => {
      const [suppliers, plantings] = await Promise.all([
        this.suppliers(row),
        this.records.get<PlantingView[]>('/plantings'),
      ]);
      const plots = named(this.farm.plots());
      if (row?.plotId && !plots.some((p) => p.value === row.plotId))
        plots.push({ value: row.plotId, label: `${row.plotName} (archivada)` });
      const inPlot = (plotId: unknown) => plantings.filter((p) => p.plotId === plotId && !p.locked);
      /** Con un solo cultivo en curso no hace falta preguntar. */
      const guess = (plotId: unknown) => {
        const list = inPlot(plotId).filter((p) => p.status === 'active');
        return list.length === 1 ? list[0]!.id : '';
      };
      return {
        title: row ? 'Editar gasto' : 'Anotar gasto',
        values: {
          category: row?.category ?? 'servicios',
          concept: row?.concept ?? '',
          date: row?.date ?? todayIso(),
          amount: row ? fieldNumber(row.amountCents / 100) : '',
          supplierId: row ? (row.supplierId ?? '') : supplierId,
          plotId: row?.plotId ?? '',
          plantingId: row?.plantingId ?? '',
          notes: row?.notes ?? '',
        },
        change: (key, v) => (key === 'plotId' ? { ...v, plantingId: guess(v['plotId']) } : v),
        fields: (v) => {
          const list: FieldDef[] = [
            {
              key: 'category',
              label: 'Tipo de gasto',
              half: true,
              options: options(EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS),
            },
            { key: 'amount', label: 'Importe (€)', type: 'decimal', half: true },
            { key: 'concept', label: 'Concepto', hint: 'Opcional. Por ejemplo, poda con dos personas.' },
            { key: 'date', label: 'Fecha', type: 'date', half: true },
            {
              key: 'supplierId',
              label: 'Proveedor',
              half: true,
              options: [none('Sin indicar'), ...suppliers],
            },
            {
              key: 'plotId',
              label: 'Parcela',
              half: true,
              options: [none('Gasto general'), ...plots],
              hint: v['plotId'] ? '' : 'No se reparte entre las parcelas.',
            },
          ];
          if (v['plotId'])
            list.push({
              key: 'plantingId',
              label: 'Cultivo',
              half: true,
              options: [
                none('Toda la parcela'),
                ...inPlot(v['plotId']).map((p) => ({
                  value: p.id,
                  label: [p.crop, p.variety, p.campaign].filter(Boolean).join(', '),
                })),
              ],
            });
          return [...list, { key: 'notes', label: 'Notas', type: 'area', rows: 2 }];
        },
        schema: expenseInput,
        save: (data: ExpenseInput) => this.editors.store('/expenses', row?.id, data, 'PUT'),
        ...this.editors.remover('/expenses', row, 'este gasto'),
      };
    });
  }

  /** Proveedores para elegir; el de la ficha también, aunque se haya archivado. */
  private async suppliers(row?: { supplierId: string | null; supplier: string | null }) {
    const list = named(await this.records.get<SupplierView[]>('/suppliers'));
    if (row?.supplierId && !list.some((s) => s.value === row.supplierId))
      list.push({ value: row.supplierId, label: `${row.supplier} (archivado)` });
    return list;
  }
}
