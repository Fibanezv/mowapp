import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ItemView, SupplierFigures, SupplierView } from '@mowapp/shared';
import { eur, todayIso } from '../core/format';
import { goodsOf, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Shares } from '../ui/shares';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { SUPPLIER_TABS, Tabs } from '../ui/tabs';
import { topParts } from '../core/shares';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { SupplierMetrics } from '../widgets/supplier-metrics';
import { CostsEditors } from './costs-editors';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** De quién se dice qué compra o qué vende. */
const TOP = 8;
const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');

/** Los proveedores de un vistazo: qué se les compra, cuánto y lo que está por recibir. */
@Component({
  selector: 'mw-suppliers-summary',
  imports: [Shares, Archived, Icon, Listing, PageTitle, Scene, State, SupplierMetrics, Tabs, Tile],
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
    } @else if (onlyList()) {
      <mw-listing title="Listado de proveedores" label="Proveedores" [items]="cards()" />
    } @else {
      <mw-supplier-metrics
        class="mb-4"
        [suppliers]="list.value()"
        [supplierId]="supplierId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid gap-4">
        <mw-tile title="Qué se compra a cada uno" note="Últimos 12 meses">
          @if (bought().length) {
            <mw-shares single="Solo se le compra" [items]="bought()" />
          } @else {
            <p class="text-ink-2">
              {{
                year.failed()
                  ? 'No se han podido cargar las compras.'
                  : 'Sin compras ni gastos en los últimos 12 meses.'
              }}
            </p>
          }
        </mw-tile>
      </div>
    }
  `,
})
export class SuppliersSummaryPage {
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
  readonly from = input<string>();
  readonly to = input<string>();
  readonly supplierId = input<string>();
  protected readonly editors = inject(CostsEditors);
  protected readonly tabs = SUPPLIER_TABS;
  protected readonly list = live<SupplierView[]>(() => '/api/v1/suppliers');
  private readonly items = live<ItemView[]>(() => '/api/v1/items');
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
        ).map((p) => ({ ...p, text: eur(p.value) }));
        const total = eur(rows.reduce((s, r) => s + r.value, 0));
        return rows.length
          ? [{ id, name, link: ['/proveedores', id], total, parts: topParts(rows, 4, eur) }]
          : [];
      });
  });
}
