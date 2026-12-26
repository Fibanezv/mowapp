import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import {
  type CostSummary,
  isLow,
  type ItemView,
  type LotView,
  type OrderView,
  type PurchaseView,
} from '@mowapp/shared';
import { expiry, longDate, money, quantity } from '../core/format';
import { Icon } from '../ui/icon';
import { Tile } from '../ui/tile';

export interface Check {
  id: string;
  name: string;
  text: string;
  link: string | string[];
  query?: Params;
  warn: boolean;
}
/** Avisos que se enseñan de una vez. */
const TOP = 6;

export const lowChecks = (items: ItemView[]): Check[] =>
  items.filter(isLow).map((i) => ({
    id: i.id,
    name: i.name,
    text: `${i.quantity ? `Quedan ${quantity(i.quantity, i.unit)}` : 'No queda nada'}, el mínimo es ${quantity(i.min, i.unit)}`,
    link: ['/almacen/articulos', i.id],
    warn: true,
  }));
/** Los que caducan antes de un mes o ya han caducado, si queda algo. */
export const expiryChecks = (lots: LotView[]): Check[] =>
  lots
    .filter((l) => l.quantity && l.expiresAt && expiry(l.expiresAt).warn)
    .map((l) => ({
      id: l.id,
      name: `Lote ${l.code}`,
      text: expiry(l.expiresAt!).text,
      link: ['/almacen/lotes', l.id],
      warn: true,
    }));

/** Pedidos con el cobro vencido. */
export const overdueChecks = (orders: OrderView[]): Check[] =>
  orders.map((o) => ({
    id: o.id,
    name: `Pedido ${o.number}, ${o.customer}`,
    text: `${money(o.totalCents - o.paidCents)} sin cobrar, venció el ${longDate(o.dueAt!)}`,
    link: ['/ventas/pedidos', o.id],
    warn: true,
  }));
/** Pedidos confirmados que todavía no se han entregado. */
export const deliveryChecks = (orders: OrderView[]): Check[] =>
  orders.map((o) => ({
    id: o.id,
    name: `Pedido ${o.number}, ${o.customer}`,
    text: `Por entregar, del ${longDate(o.date)}`,
    link: ['/ventas/pedidos', o.id],
    warn: false,
  }));
/** Labores y artículos sin precio: el coste real es mayor. */
export function costChecks({ activities, items }: CostSummary['missing'], canPrice: boolean): Check[] {
  return [
    ...(activities
      ? [
          {
            id: 'horas',
            name: 'Horas sin precio',
            text: `En ${activities === 1 ? 'una labor' : `${activities} labores`}`,
            link: canPrice ? '/empresa/datos' : '/labores/detalle',
            warn: false,
          },
        ]
      : []),
    ...items.map((i) => ({
      id: i.id,
      name: i.name,
      text: 'Sin coste: lo que se gasta no se suma',
      link: ['/almacen/articulos', i.id],
      warn: false,
    })),
  ];
}
/** Clientes o proveedores a los que no se puede llamar ni escribir, en un solo aviso si son varios. */
export function contactChecks(
  parties: { id: string; name: string; phone: string | null; email: string | null }[],
  path: string,
  many: string,
): Check[] {
  const none = parties.filter((p) => !p.phone && !p.email);
  if (!none.length) return [];
  const [first] = none;
  const text = 'Sin teléfono ni correo';
  return [
    none.length === 1
      ? { id: 'contacto', name: first!.name, text, link: [path, first!.id], warn: false }
      : { id: 'contacto', name: `${none.length} ${many}`, text, link: `${path}/detalle`, warn: false },
  ];
}
/** Compras que todavía no han llegado. */
export const purchaseChecks = (purchases: PurchaseView[]): Check[] =>
  purchases.map((p) => ({
    id: p.id,
    name: `Compra a ${p.supplier}`,
    text: `Por recibir desde el ${longDate(p.date)}, ${money(p.totalCents)}`,
    link: ['/costes/compras', p.id],
    warn: false,
  }));

/** Lo que conviene mirar, con su enlace. Si no hay nada, no ocupa sitio. */
@Component({
  selector: 'mw-checks',
  imports: [Icon, RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[hidden]': '!checks().length' },
  template: `<mw-tile title="Por revisar">
    <ul>
      @for (c of shown(); track c.id) {
        <li class="border-line border-t">
          <a
            class="group flex min-h-11 items-center justify-between gap-3 py-2"
            [routerLink]="c.link"
            [queryParams]="c.query"
            ><span class="min-w-0 leading-snug"
              ><span class="block font-medium underline-offset-4 group-hover:underline">{{ c.name }}</span
              ><span class="text-sm" [class]="c.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                c.text
              }}</span></span
            ><mw-icon class="text-ink-2" name="right" [size]="16"
          /></a>
        </li>
      }
    </ul>
    @if (checks().length > shown().length) {
      <p class="text-ink-2 mt-2 text-sm">Y {{ checks().length - shown().length }} más.</p>
    }
  </mw-tile>`,
})
export class Checks {
  readonly checks = input.required<Check[]>();
  protected readonly shown = computed(() => this.checks().slice(0, TOP));
}
