import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isLow, ITEM_CATEGORY_LABELS, type ItemView, type LotView, type Page } from '@mowapp/shared';
import { expiry, price, quantity } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { inGroup, type StockGroup } from '../core/stock';
import { stockYear } from '../core/stock-figures';
import { type Column, DataTable, whole } from '../ui/data-table';
import { State } from '../ui/state';
import { STOCK_TABS, Tabs } from '../ui/tabs';
import { free } from './editors';
import { PageTitle } from '../shell/page-title';

const NONE = '–';

/** Todo lo de Almacén en una página: los productos, el material y los lotes. */
@Component({
  selector: 'mw-stock-detail',
  imports: [DataTable, PageTitle, RouterLink, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Almacén</h1></header>
    <mw-tabs label="Almacén" [tabs]="tabs" />

    <section class="mb-8" aria-labelledby="detalle-productos">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-productos" class="title text-lg">Productos</h2>
        <a class="more" routerLink="/almacen/productos">Ver productos</a>
      </header>
      <div class="panel">
        @if (products()?.items?.length === 0) {
          <mw-state class="p-5" title="Todavía no hay productos" />
        } @else {
          <mw-table
            file="Productos"
            caption="Productos"
            [columns]="itemColumns()"
            [page]="products()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            [failed]="items.status() === 'error'"
            (edit)="openItem($event)"
            (retry)="items.reload()"
          />
        }
      </div>
    </section>

    <section class="mb-8" aria-labelledby="detalle-lotes">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-lotes" class="title text-lg">Lotes con existencias</h2>
        <a class="more" routerLink="/almacen/lotes">Ver lotes</a>
      </header>
      <div class="panel">
        @if (lots.hasValue() && !lots.value().total) {
          <mw-state class="p-5" title="No hay lotes con existencias" />
        } @else {
          <mw-table
            file="Lotes con existencias"
            caption="Lotes con existencias"
            [columns]="lotColumns"
            [page]="lots.hasValue() ? lots.value() : null"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            [failed]="lots.status() === 'error'"
            (edit)="openLot($event)"
            (retry)="lots.reload()"
          />
        }
      </div>
      @if (lots.hasValue() && lots.value().total > lots.value().items.length) {
        <a class="more" routerLink="/almacen/lotes/detalle">Ver los {{ lots.value().total }} lotes</a>
      }
    </section>

    <section aria-labelledby="detalle-material">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-material" class="title text-lg">Materiales</h2>
        <a class="more" routerLink="/almacen/material">Ver materiales</a>
      </header>
      <div class="panel">
        @if (material()?.items?.length === 0) {
          <mw-state class="p-5" title="Todavía no hay material" />
        } @else {
          <mw-table
            file="Materiales"
            caption="Materiales"
            [columns]="itemColumns()"
            [page]="material()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            [failed]="items.status() === 'error'"
            (edit)="openItem($event)"
            (retry)="items.reload()"
          />
        }
      </div>
      <p class="text-ink-2 mt-2 text-sm">
        @if (year.failed()) {
          No se han podido cargar las entradas y salidas.
        } @else {
          Entradas y salidas de los últimos 12 meses.
        }
      </p>
    </section>
  `,
  styles: `
    .more {
      display: inline-flex;
      min-height: 2.75rem;
      align-items: center;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class StockDetailPage {
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly tabs = STOCK_TABS;
  protected readonly always = () => true;
  protected readonly items = live<ItemView[]>(() => '/api/v1/items');
  protected readonly lots = live<Page<LotView>>(() => '/api/v1/lots?pageSize=50');
  protected readonly year = stockYear();

  private readonly of = (group: StockGroup) =>
    this.items.hasValue() ? whole(this.items.value().filter((i) => inGroup(i.category, group))) : null;
  protected readonly products = computed(() => this.of('harvest'));
  protected readonly material = computed(() => this.of('material'));
  protected readonly itemColumns = computed<Column<ItemView>[]>(() => [
    { label: 'Artículo', text: (i) => i.name },
    { label: 'Tipo', text: (i) => i.crop ?? ITEM_CATEGORY_LABELS[i.category] },
    {
      label: 'Hay',
      main: true,
      numeric: true,
      text: (i) => quantity(i.quantity, i.unit) + (isLow(i) ? ', bajo mínimo' : ''),
      tag: (i) => (isLow(i) ? 'warn' : null),
    },
    { label: 'Mínimo', numeric: true, text: (i) => (i.min ? quantity(i.min, i.unit) : NONE) },
    { label: 'Libre', numeric: true, text: (i) => quantity(free(i), i.unit) },
    { label: 'Entradas', numeric: true, text: (i) => this.moved(i, true) },
    { label: 'Salidas', numeric: true, text: (i) => this.moved(i, false) },
    // Solo a quien lleva el almacén.
    ...(this.session.can('stock.manage')
      ? [
          {
            label: 'Valor',
            numeric: true,
            text: (i: ItemView) =>
              i.unitCost === null ? NONE : price(+(i.unitCost * i.quantity).toFixed(2)),
          },
        ]
      : []),
  ]);
  protected readonly lotColumns: Column<LotView>[] = [
    { label: 'Lote', text: (l) => l.code },
    { label: 'Artículo', text: (l) => l.item },
    { label: 'Origen', text: (l) => [...new Set(l.origins.map((o) => o.plotName))].join(', ') || NONE },
    { label: 'Caducidad', text: (l) => (l.expiresAt ? expiry(l.expiresAt).text : NONE) },
    { label: 'Entró', numeric: true, text: (l) => quantity(l.entered, l.unit) },
    { label: 'Queda', numeric: true, text: (l) => quantity(l.quantity, l.unit) },
  ];

  private moved(item: ItemView, entries: boolean) {
    const rows = this.year.shown()?.rows;
    if (!rows) return this.year.failed() ? NONE : '…';
    const total = rows
      .filter((r) => r.itemId === item.id && (r.flow === 'in') === entries)
      .reduce((s, r) => s + r.quantity, 0);
    return total ? quantity(+total.toFixed(3), item.unit) : NONE;
  }
  protected openItem(i: ItemView) {
    void this.router.navigate(['/almacen/articulos', i.id]);
  }
  protected openLot(l: LotView) {
    void this.router.navigate(['/almacen/lotes', l.id]);
  }
}
