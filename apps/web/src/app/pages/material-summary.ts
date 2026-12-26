import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ItemView } from '@mowapp/shared';
import { num, quantity } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { inGroup } from '../core/stock';
import { stockYear } from '../core/stock-figures';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { MATERIAL_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { StockMetrics } from '../widgets/stock-metrics';
import { type Check, Checks, lowChecks } from './checks';
import { Editors } from './editors';
import { Listing } from '../widgets/listing';
import { itemCards } from './item-cards';
import { PageTitle } from '../shell/page-title';

/** Lo que se compra para trabajar: consumibles y herramientas, cuánto queda y dónde se gasta. */
@Component({
  selector: 'mw-material-summary',
  imports: [Archived, Checks, Icon, Listing, PageTitle, Scene, State, StockMetrics, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Materiales</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="items" to="/almacen/material/detalle" group="material" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.item()">
            <mw-icon name="plus" />Añadir material
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Materiales" [tabs]="tabs" />
    @if (list.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido cargar el material"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!list.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!items().length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay material"
        text="Añade abonos, gasóleo, tijeras, cajas… con cuánto hay y el mínimo que quieres tener."
      >
        <mw-scene name="store" />
      </mw-state>
    } @else {
      <mw-stock-metrics
        class="mb-4"
        group="material"
        [items]="items()"
        [itemId]="itemId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid items-start gap-4" [class.lg:grid-cols-[1.7fr_1fr]]="checks().length">
        <mw-tile title="Dónde se ha usado" note="Últimos 12 meses">
          @if (uses().length) {
            <ul class="grid gap-x-10 2xl:grid-cols-2">
              @for (u of uses(); track u.plot) {
                <li class="border-line border-t py-2.5">
                  <p class="flex items-baseline justify-between gap-3">
                    <span class="font-medium">{{ u.plot }}</span><span
                      class="text-ink-2 text-sm whitespace-nowrap"
                      >{{ u.times }}</span
                    >
                  </p>
                  <p class="text-ink-2 text-sm">{{ u.what }}</p>
                </li>
              }
            </ul>
          } @else {
            <p class="text-ink-2">
              {{
                year.failed()
                  ? 'No se han podido cargar los movimientos.'
                  : 'Ninguna labor ha gastado material. Al anotar una se puede indicar qué se usó.'
              }}
            </p>
          }
        </mw-tile>
        <mw-checks [checks]="checks()" />
      </div>
      <mw-listing title="Listado de materiales" label="Existencias de material" [items]="cards()" />
    }
  `,
})
export class MaterialSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly itemId = input<string>();
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = MATERIAL_TABS;
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly list = live<ItemView[]>(() => '/api/v1/items');
  protected readonly year = stockYear();
  private readonly rows = computed(() => this.year.shown()?.rows ?? []);
  protected readonly items = computed(() =>
    (this.list.hasValue() ? this.list.value() : []).filter((i) => inGroup(i.category, 'material')),
  );
  protected readonly uses = computed(() => {
    const plots = new Map<string, { count: number; items: Map<string, { n: number; unit: string }> }>();
    for (const r of this.rows()) {
      if (r.flow !== 'work' || !r.plot || !inGroup(r.category, 'material')) continue;
      const plot = plots.get(r.plot) ?? { count: 0, items: new Map() };
      plot.count += r.count;
      const item = plot.items.get(r.item) ?? { n: 0, unit: r.unit };
      item.n += r.quantity;
      plot.items.set(r.item, item);
      plots.set(r.plot, plot);
    }
    return [...plots]
      .sort(([, a], [, b]) => b.count - a.count)
      .slice(0, 8)
      .map(([plot, { count, items }]) => ({
        plot,
        times: count === 1 ? '1 vez' : `${num(count)} veces`,
        what: [...items].map(([name, i]) => `${name}: ${quantity(+i.n.toFixed(3), i.unit)}`).join(', '),
      }));
  });
  protected readonly cards = computed(() => itemCards(this.items()));
  protected readonly checks = computed((): Check[] => [
    ...lowChecks(this.items()),
    ...this.items()
      .filter((i) => !i.min)
      .map((i) => ({
        id: `min-${i.id}`,
        name: i.name,
        text: 'Sin mínimo: no avisará cuando se acabe',
        link: ['/almacen/articulos', i.id],
        warn: false,
      })),
  ]);
}
