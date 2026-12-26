import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { isLow, ITEM_CATEGORY_LABELS, type ItemCategory, type ItemView } from '@mowapp/shared';
import { num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { inGroup, type StockGroup } from '../core/stock';
import { stockYear } from '../core/stock-figures';
import { type Column, DataTable, whole } from '../ui/data-table';
import { Icon } from '../ui/icon';
import type { Action } from '../ui/more';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { MATERIAL_TABS, PRODUCT_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { Editors, free } from './editors';
import { PageTitle } from '../shell/page-title';

const valueOf = (i: ItemView) => +((i.unitCost ?? 0) * i.quantity).toFixed(2);
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Cada artículo con sus datos: el material o los productos cosechados, según la ruta. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-items',
  imports: [Archived, DataTable, Icon, PageTitle, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>{{ text().title }}</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="items" [to]="text().path" [open]="archived()" [group]="group()" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.item(undefined, text().category)">
            <mw-icon name="plus" />{{ text().add }}
          </button>
        }
      </div>
    </header>
    <mw-tabs [label]="text().title" [tabs]="text().tabs" />
    @if (items().length) {
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <label class="basis-64 max-sm:w-full max-sm:basis-full"
          ><span class="mb-1 block text-sm font-semibold">Buscar</span>
          <input class="field" type="search" placeholder="Nombre o cultivo" (input)="search($event)" />
        </label>
        @if (filters().length > 1) {
          <div class="flex flex-wrap gap-1" role="group" aria-label="Mostrar">
            @for (f of filters(); track f.id) {
              <button
                class="rounded-plot min-h-11 px-3 font-medium"
                [class]="filter() === f.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
                [attr.aria-pressed]="filter() === f.id"
                (click)="show(f.id)"
              >
                {{ f.label }}
              </button>
            }
          </div>
        }
      </div>
    }
    <section aria-label="Artículos">
      @if (list.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido cargar la lista"
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else {
        @if (rows().length) {
          <mw-table
            class="panel"
            [caption]="text().title"
            [file]="text().title"
            [columns]="columns()"
            [page]="page()"
            [paged]="false"
            [link]="to"
            [actions]="canEdit() ? actions : null"
          />
        } @else {
          <mw-state class="panel p-5" [title]="empty().title" [text]="empty().text">
            @if (empty().first) {
              <mw-scene [name]="group() === 'harvest' ? 'harvest' : 'store'" />
            }
          </mw-state>
        }
        @if (rows().length && !archived()) {
          <p class="text-ink-2 mt-3 text-sm">
            {{
              year.failed()
                ? 'No se han podido cargar las entradas y salidas de los últimos 12 meses.'
                : 'Entradas y salidas de los últimos 12 meses.'
            }}
          </p>
        }
      }
    </section>
  `,
})
export class ItemsPage {
  /** La fija la ruta. */
  readonly group = input<StockGroup>('material');
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  /** Categoría o `low`. Vive en la dirección, para llegar desde el resumen. */
  readonly mostrar = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly q = signal('');
  protected readonly filter = computed(() => this.mostrar() ?? '');
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly list = live<ItemView[]>(() => `/api/v1/items?archived=${this.archived()}`);
  protected readonly year = stockYear();

  protected readonly text = computed(() =>
    this.group() === 'harvest'
      ? {
          title: 'Productos',
          path: '/almacen/productos/detalle',
          tabs: PRODUCT_TABS,
          add: 'Nuevo producto',
          category: 'cosecha' as ItemCategory,
        }
      : {
          title: 'Materiales',
          path: '/almacen/material/detalle',
          tabs: MATERIAL_TABS,
          add: 'Añadir material',
          category: 'insumo' as ItemCategory,
        },
  );
  protected readonly items = computed(() =>
    (this.list.hasValue() ? this.list.value() : []).filter((i) => inGroup(i.category, this.group())),
  );
  private readonly low = computed(() => this.items().filter(isLow).length);
  protected readonly filters = computed(() => [
    { id: '', label: 'Todo' },
    ...(this.group() === 'harvest'
      ? []
      : [
          { id: 'insumo', label: 'Consumibles' },
          { id: 'material', label: 'Herramientas' },
        ]),
    ...(this.low() || this.filter() === 'low' ? [{ id: 'low', label: `Bajo mínimo (${this.low()})` }] : []),
  ]);
  protected readonly rows = computed(() => {
    const words = plain(this.q()).split(/\s+/).filter(Boolean);
    const filter = this.filter();
    return this.items().filter(
      (i) =>
        (!filter || (filter === 'low' ? isLow(i) : i.category === filter)) &&
        words.every((w) => plain(`${i.name} ${i.crop ?? ''}`).includes(w)),
    );
  });
  protected readonly page = computed(() => whole(this.rows()));
  protected readonly columns = computed((): Column<ItemView>[] => {
    const rows = this.rows();
    return [
      { label: 'Artículo', text: (i) => i.name },
      this.group() === 'harvest'
        ? { label: 'Cultivo', text: (i) => i.crop ?? '–' }
        : { label: 'Tipo', text: (i) => ITEM_CATEGORY_LABELS[i.category] },
      ...(rows.some(isLow)
        ? [
            {
              label: 'Aviso',
              text: (i: ItemView) => (isLow(i) ? 'Bajo mínimo' : ''),
              tag: (i: ItemView) => (isLow(i) ? ('warn' as const) : null),
            },
          ]
        : []),
      { label: 'Hay', numeric: true, main: true, text: (i) => quantity(i.quantity, i.unit) },
      { label: 'Mínimo', numeric: true, text: (i) => (i.min ? quantity(i.min, i.unit) : '–') },
      ...(rows.some((i) => i.reserved)
        ? [
            {
              label: 'En pedidos',
              numeric: true,
              text: (i: ItemView) => (i.reserved ? quantity(i.reserved, i.unit) : '–'),
            },
          ]
        : []),
      ...(rows.some((i) => i.trackLots)
        ? [
            {
              label: 'Lotes',
              numeric: true,
              text: (i: ItemView) => (i.trackLots ? num(i.lots.length) : '–'),
            },
          ]
        : []),
      { label: 'Entradas', numeric: true, text: (i) => this.moved(i, true) },
      { label: 'Salidas', numeric: true, text: (i) => this.moved(i, false) },
      // Solo a quien lleva el almacén.
      ...(this.canEdit()
        ? [
            {
              label: 'Valor',
              numeric: true,
              text: (i: ItemView) => (i.unitCost === null ? '–' : price(valueOf(i))),
              raw: (i: ItemView) => (i.unitCost === null ? null : valueOf(i)),
            },
          ]
        : []),
    ];
  });
  protected readonly actions = (i: ItemView): Action[] =>
    this.archived()
      ? [{ label: 'Recuperar', icon: 'undo', run: () => this.restore(i) }]
      : [
          { label: 'Anotar entrada', icon: 'plus', run: () => this.editors.movement(i, 'entrada') },
          {
            label: 'Anotar salida',
            icon: 'minus',
            disabled: !free(i),
            run: () => this.editors.movement(i, 'salida'),
          },
          { label: 'Editar', icon: 'edit', run: () => this.editors.item(i) },
          { label: 'Archivar', icon: 'archive', run: () => this.archive(i) },
        ];
  private moved(item: ItemView, entries: boolean) {
    const rows = this.year.shown()?.rows;
    if (!rows) return this.year.failed() ? '–' : '…';
    const total = rows
      .filter((r) => r.itemId === item.id && (r.flow === 'in') === entries)
      .reduce((s, r) => s + r.quantity, 0);
    return total ? quantity(+total.toFixed(3), item.unit) : '–';
  }
  protected readonly to = (i: ItemView) => ['/almacen/articulos', i.id];
  protected readonly empty = computed(() => {
    if (this.q() || this.filter())
      return {
        title: 'Nada con estos filtros',
        text: 'Prueba con otra palabra o quita algún filtro.',
        first: false,
      };
    if (this.archived()) return { title: 'No hay nada archivado', text: '', first: false };
    return this.group() === 'harvest'
      ? {
          title: 'Todavía no hay productos',
          text: 'Añade lo que guardas al cosechar y podrás elegirlo al anotar cada cosecha.',
          first: true,
        }
      : {
          title: 'Todavía no hay material',
          text: 'Añade abonos, gasóleo, tijeras, cajas… con cuánto hay y el mínimo que quieres tener.',
          first: true,
        };
  });

  protected show(id: string) {
    void this.router.navigate([], {
      queryParams: { mostrar: id || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  protected search(event: Event) {
    this.q.set((event.target as HTMLInputElement).value);
  }
  protected archive(i: ItemView) {
    return this.records.archive(`/items/${i.id}`, i.name);
  }
  protected restore(i: ItemView) {
    return this.records.run('POST', `/items/${i.id}/restore`, `Recuperado: ${i.name}`);
  }
}
