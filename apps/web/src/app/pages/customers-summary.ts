import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { CustomerView, ItemView, OrderFigures, OrderView, Page } from '@mowapp/shared';
import { eur, money, todayIso } from '../core/format';
import { amountOf, goodsOf, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { Shares } from '../ui/shares';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CUSTOMER_TABS, Tabs } from '../ui/tabs';
import { topParts } from '../core/shares';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { SalesMetrics } from '../widgets/sales-metrics';
import { SalesEditors } from './sales-editors';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** De quién se dice qué compra o qué vende. */
const TOP = 8;

/** Los clientes de un vistazo: qué compran, cuánto y lo que deben. */
@Component({
  selector: 'mw-customers-summary',
  imports: [Shares, Archived, Icon, Listing, PageTitle, SalesMetrics, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Clientes</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="customers" to="/clientes/detalle" />
        @if (session.can('sales.manage')) {
          <button class="btn btn-primary" (click)="editors.customer()">
            <mw-icon name="plus" />Nuevo cliente
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Clientes" [tabs]="tabs" />
    @if (list.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los clientes"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!list.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!list.value().length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay clientes"
        text="Añade a quien compra para poder hacer pedidos."
      >
        <mw-scene name="customers" />
      </mw-state>
    } @else if (onlyList()) {
      <mw-listing title="Listado de clientes" label="Clientes" [items]="cards()" />
    } @else {
      <mw-sales-metrics
        class="mb-4"
        by="customer"
        [customers]="list.value()"
        [customerId]="customerId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid gap-4">
        <mw-tile title="Qué compra cada uno" note="Últimos 12 meses">
          @if (bought().length) {
            <mw-shares single="Solo compra" [items]="bought()" />
          } @else {
            <p class="text-ink-2">
              {{
                year.failed() ? 'No se han podido cargar las ventas.' : 'Sin ventas en los últimos 12 meses.'
              }}
            </p>
          }
        </mw-tile>
      </div>
    }
  `,
})
export class CustomersSummaryPage {
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
  readonly from = input<string>();
  readonly to = input<string>();
  readonly customerId = input<string>();
  protected readonly editors = inject(SalesEditors);
  protected readonly session = inject(Session);
  protected readonly tabs = CUSTOMER_TABS;
  protected readonly list = live<CustomerView[]>(() => '/api/v1/customers');
  private readonly items = live<ItemView[]>(() => '/api/v1/items');
  private readonly late = live<Page<OrderView>>(() => '/api/v1/orders?payment=overdue&sort=due&pageSize=100');
  protected readonly year = ranged<OrderFigures>('/api/v1/orders/figures', () => lastYear(todayIso()));
  private readonly overdue = computed(() => (this.late.hasValue() ? this.late.value().items : []));

  /** Primero los que deben algo vencido y, después, los que más han comprado. */
  protected readonly cards = computed((): ListItem[] => {
    const products = this.year.shown()?.data.products ?? [];
    const items = this.items.hasValue() ? this.items.value() : [];
    return this.list
      .value()!
      .map((c) => {
        const late = this.overdue().filter((o) => o.customerId === c.id);
        const due = late.reduce((s, o) => s + o.totalCents - o.paidCents, 0);
        const left = c.soldCents - c.paidCents;
        return {
          id: c.id,
          name: c.name,
          link: ['/clientes', c.id],
          warn: due > 0,
          detail: due
            ? `${money(due)} vencidos`
            : left > 0
              ? `${money(left)} por cobrar`
              : left < 0
                ? `${money(-left)} a devolver`
                : c.orders
                  ? 'Todo cobrado'
                  : 'Sin pedidos',
          value: eur(c.soldCents),
          sold: c.soldCents,
          art: {
            goods: goodsOf(
              products.filter((p) => p.customerId === c.id),
              items,
              'cosecha',
            ),
          },
        };
      })
      .sort((a, b) => Number(b.warn) - Number(a.warn) || b.sold - a.sold || a.name.localeCompare(b.name));
  });
  protected readonly bought = computed(() => {
    const products = this.year.shown()?.data.products ?? [];
    return this.cards()
      .slice(0, TOP)
      .flatMap(({ id, name }) => {
        const own = products.filter((p) => p.customerId === id);
        const rows = sums(
          own,
          (p) => p.name,
          (p) => p.cents,
        ).map((p) => ({
          ...p,
          text: [eur(p.value), amountOf(own.filter((o) => o.name === p.name))].filter(Boolean).join(', '),
        }));
        const total = eur(rows.reduce((s, r) => s + r.value, 0));
        return rows.length
          ? [{ id, name, link: ['/clientes', id], total, parts: topParts(rows, 4, eur) }]
          : [];
      });
  });
}
