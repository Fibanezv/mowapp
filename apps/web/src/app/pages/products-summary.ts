import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemView, LotView, Page } from '@mowapp/shared';
import { quantity } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { stockYear } from '../core/stock-figures';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { PRODUCT_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { StockMetrics } from '../widgets/stock-metrics';
import { type Check, Checks, expiryChecks, lowChecks } from './checks';
import { Editors } from './editors';
import { Listing } from '../widgets/listing';
import { itemCards } from './item-cards';
import { PageTitle } from '../shell/page-title';

/** Lo que se guarda para vender: cuánto queda, qué entra y sale y de qué parcelas viene. */
@Component({
  selector: 'mw-products-summary',
  imports: [
    Amounts,
    Archived,
    Checks,
    Icon,
    Listing,
    PageTitle,
    RouterLink,
    Scene,
    State,
    StockMetrics,
    Tabs,
    Tile,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Productos</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="items" to="/almacen/productos/detalle" group="harvest" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.item(undefined, 'cosecha')">
            <mw-icon name="plus" />Nuevo producto
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Productos" [tabs]="tabs" />
    @if (list.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los productos"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!list.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!items().length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay productos"
        text="Añade lo que guardas al cosechar y podrás elegirlo al anotar cada cosecha."
      >
        <mw-scene name="harvest" />
      </mw-state>
    } @else {
      <mw-stock-metrics
        class="mb-4"
        group="harvest"
        [items]="items()"
        [itemId]="itemId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid items-start gap-4" [class.lg:grid-cols-[1.7fr_1fr]]="checks().length">
        <mw-tile title="De qué parcelas viene" note="Últimos 12 meses">
          <div class="grid gap-x-10 gap-y-6 2xl:grid-cols-2">
            @for (g of origins(); track g.id) {
              <section [attr.aria-label]="g.name">
                <h3 class="text-ink-2 mb-3 text-sm font-semibold">{{ g.name }}</h3>
                <mw-amounts [items]="g.rows" />
              </section>
            } @empty {
              <p class="text-ink-2">
                {{
                  year.failed()
                    ? 'No se han podido cargar los movimientos.'
                    : 'Ninguna cosecha ha entrado en el almacén. Al anotar una se puede guardar aquí.'
                }}
              </p>
            }
          </div>
          <a
            class="mt-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
            routerLink="/campo/cosechas"
            >Ver cosechas</a
          >
        </mw-tile>
        <mw-checks [checks]="checks()" />
      </div>
      <mw-listing title="Listado de productos" label="Existencias de productos" [items]="cards()" />
    }
  `,
})
export class ProductsSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly itemId = input<string>();
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = PRODUCT_TABS;
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly list = live<ItemView[]>(() => '/api/v1/items');
  private readonly lots = live<Page<LotView>>(() => '/api/v1/lots?pageSize=100');
  protected readonly year = stockYear();
  protected readonly items = computed(() =>
    (this.list.hasValue() ? this.list.value() : []).filter((i) => i.category === 'cosecha'),
  );
  protected readonly origins = computed(() =>
    this.items().flatMap((item) => {
      const plots = new Map<string, number>();
      for (const r of this.year.shown()?.rows ?? [])
        if (r.itemId === item.id && r.flow === 'in') {
          const name = r.plot ?? 'Sin cosecha anotada';
          plots.set(name, (plots.get(name) ?? 0) + r.quantity);
        }
      const rows = [...plots]
        .map(([name, value]) => ({ name, value, text: quantity(+value.toFixed(3), item.unit) }))
        .sort((a, b) => b.value - a.value);
      return rows.length ? [{ id: item.id, name: item.name, rows }] : [];
    }),
  );
  protected readonly cards = computed(() => itemCards(this.items()));
  protected readonly checks = computed((): Check[] => {
    const own = new Set(this.items().map((i) => i.id));
    const lots = this.lots.hasValue() ? this.lots.value().items.filter((l) => own.has(l.itemId)) : [];
    return [
      ...expiryChecks(lots),
      ...lowChecks(this.items()),
      ...this.items()
        .filter((i) => !i.cropId)
        .map((i) => ({
          id: `cultivo-${i.id}`,
          name: i.name,
          text: 'Sin cultivo: no se propondrá al cosechar',
          link: ['/almacen/articulos', i.id],
          warn: false,
        })),
    ];
  });
}
