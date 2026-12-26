import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ItemView, Page, PurchaseView, SupplierFigures, SupplierView } from '@mowapp/shared';
import { eur, todayIso } from '../core/format';
import { goodsOf, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { SUPPLIER_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { SupplierMetrics } from '../widgets/supplier-metrics';
import { type Check, Checks, contactChecks, purchaseChecks } from './checks';
import { CostsEditors } from './costs-editors';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** De quién se dice qué compra o qué vende. */
const TOP = 8;
const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');

/** Los proveedores de un vistazo: qué se les compra, cuánto y lo que está por recibir. */
@Component({
  selector: 'mw-suppliers-summary',
  imports: [Amounts, Archived, Checks, Icon, Listing, PageTitle, Scene, State, SupplierMetrics, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Proveedores</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="suppliers" to="/proveedores/detalle" />
        <button class="btn btn-primary" (click)="editors.supplier()">
          <mw-icon name="plus" />Nuevo proveedor
        </button>
      </div>
    </header>
    <mw-tabs label="Proveedores" [tabs]="tabs" />
    @if (list.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los proveedores"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!list.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!list.value().length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay proveedores"
        text="Añade a quien te vende para poder anotar compras."
      >
        <mw-scene name="store" />
      </mw-state>
    } @else {
      <mw-supplier-metrics
        class="mb-4"
        [suppliers]="list.value()"
        [supplierId]="supplierId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid items-start gap-4" [class.lg:grid-cols-[1.7fr_1fr]]="checks().length">
        <mw-tile title="Qué se compra a cada uno" note="Últimos 12 meses">
          <div class="grid gap-x-10 gap-y-6 xl:grid-cols-2">
            @for (g of bought(); track g.id) {
              <section [attr.aria-label]="g.name">
                <h3 class="text-ink-2 mb-3 text-sm font-semibold">{{ g.name }}</h3>
                <mw-amounts [items]="g.rows" />
              </section>
            } @empty {
              <p class="text-ink-2">
                {{
                  year.failed()
                    ? 'No se han podido cargar las compras.'
                    : 'Sin compras ni gastos en los últimos 12 meses.'
                }}
              </p>
            }
          </div>
        </mw-tile>
        <mw-checks [checks]="checks()" />
      </div>
      <mw-listing title="Listado de proveedores" label="Proveedores" [items]="cards()" />
    }
  `,
})
export class SuppliersSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly supplierId = input<string>();
  protected readonly editors = inject(CostsEditors);
  protected readonly tabs = SUPPLIER_TABS;
  protected readonly list = live<SupplierView[]>(() => '/api/v1/suppliers');
  private readonly items = live<ItemView[]>(() => '/api/v1/items');
  private readonly pending = live<Page<PurchaseView>>(
    () => '/api/v1/purchases?status=pending&sort=date&pageSize=100',
  );
  protected readonly year = ranged<SupplierFigures>('/api/v1/suppliers/figures', () => lastYear(todayIso()));

  /** Primero a los que más se compra. */
  protected readonly cards = computed((): ListItem[] => {
    const things = this.year.shown()?.data.things ?? [];
    const items = this.items.hasValue() ? this.items.value() : [];
    return this.list
      .value()!
      .map((s) => ({
        id: s.id,
        name: s.name,
        link: ['/proveedores', s.id],
        detail:
          [count(s.purchases, 'compra'), count(s.expenses, 'gasto')].filter(Boolean).join(', ') ||
          'Sin compras',
        value: eur(s.boughtCents + s.spentCents),
        sum: s.boughtCents + s.spentCents,
        art: {
          goods: goodsOf(
            things.filter((t) => t.supplierId === s.id),
            items,
            'insumo',
          ),
        },
      }))
      .sort((a, b) => b.sum - a.sum || a.name.localeCompare(b.name));
  });
  protected readonly bought = computed(() => {
    const things = this.year.shown()?.data.things ?? [];
    return this.cards()
      .slice(0, TOP)
      .flatMap(({ id, name }) => {
        const own = things.filter((t) => t.supplierId === id);
        const rows = sums(
          own,
          (t) => t.name,
          (t) => t.cents,
        )
          .slice(0, 5)
          .map((p) => ({ ...p, text: eur(p.value) }));
        return rows.length ? [{ id, name, rows }] : [];
      });
  });
  protected readonly checks = computed((): Check[] => [
    ...purchaseChecks(this.pending.hasValue() ? this.pending.value().items : []),
    ...contactChecks(this.list.value()!, '/proveedores', 'proveedores'),
  ]);
}
