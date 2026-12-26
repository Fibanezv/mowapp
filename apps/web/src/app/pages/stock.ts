import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  isLow,
  ITEM_CATEGORIES,
  ITEM_CATEGORY_LABELS,
  type ItemCategory,
  type ItemView,
} from '@mowapp/shared';
import { quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { CATEGORY_ICONS, Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { STOCK_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { Editors } from './editors';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'mw-stock-page',
  imports: [Archived, Icon, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">{{ category() ? 'Herramientas' : 'Almacén' }}</h1>
      <div class="flex flex-wrap gap-2">
        @if (canEdit() && items().length) {
          <button class="btn btn-quiet" (click)="editors.movement()">Anotar movimiento</button>
        }
        <mw-archived
          path="items"
          [to]="category() ? '/almacen/herramientas' : '/almacen'"
          [open]="archived()"
          [category]="category()"
        />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.item(undefined, category())">
            <mw-icon name="plus" />{{ category() ? 'Añadir' : 'Nuevo artículo' }}
          </button>
        }
      </div>
    </header>
    @if (!category()) {
      <mw-tabs label="Almacén" [tabs]="tabs" />
    }
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          [placeholder]="category() ? 'Nombre' : 'Nombre o cultivo'"
          (input)="search($event)"
        />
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
    <section class="panel max-w-5xl has-[mw-scene]:max-w-none" aria-label="Artículos">
      @if (list.status() === 'error') {
        <mw-state
          class="p-5"
          kind="error"
          title="No se ha podido cargar la lista"
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="p-5" kind="loading" />
      } @else {
        <ul>
          @for (i of rows(); track i.id) {
            <li class="border-line flex items-center gap-3 border-b last:border-0">
              <a
                class="hover:bg-sunken flex min-h-16 min-w-0 flex-1 items-center gap-4 px-5 py-3 leading-snug"
                [routerLink]="['/almacen/articulos', i.id]"
              >
                <mw-icon class="text-ink-2" [name]="icons[i.category]" />
                <span class="min-w-0 flex-1"
                  ><span class="block font-medium break-words">{{ i.name }}</span
                  ><span class="text-ink-2 text-sm">{{ detail(i) }}</span></span
                >
                <span class="text-right"
                  ><span class="figure block text-lg whitespace-nowrap">{{
                    quantity(i.quantity, i.unit)
                  }}</span>
                  @if (isLow(i)) {
                    <span class="text-danger text-sm font-semibold">Bajo mínimo</span>
                  }
                </span>
                <mw-icon class="text-ink-2" name="right" [size]="18" />
              </a>
              @if (archived() && canEdit()) {
                <button
                  class="btn btn-quiet mr-4"
                  [attr.aria-label]="'Recuperar ' + i.name"
                  (click)="restore(i)"
                >
                  Recuperar
                </button>
              }
            </li>
          } @empty {
            <li class="p-5">
              <mw-state [title]="empty().title" [text]="empty().text">
                @if (empty().first) {
                  <mw-scene name="store" />
                }
              </mw-state>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class StockPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  protected readonly tabs = STOCK_TABS;
  protected readonly icons = CATEGORY_ICONS;
  protected readonly quantity = quantity;
  protected readonly isLow = isLow;
  protected readonly q = signal('');
  /** Solo los artículos de una categoría. La fija la ruta. */
  readonly category = input<ItemCategory>();
  /** Categoría o `low`. Vive en la dirección, para llegar desde el panel. */
  readonly mostrar = input<string>();
  protected readonly filter = computed(() => this.mostrar() ?? '');
  private readonly router = inject(Router);
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly list = live<ItemView[]>(() => `/api/v1/items?archived=${this.archived()}`);

  protected readonly items = computed(() =>
    (this.list.hasValue() ? this.list.value() : []).filter(
      (i) => !this.category() || i.category === this.category(),
    ),
  );
  private readonly low = computed(() => this.items().filter(isLow).length);
  protected readonly filters = computed(() => [
    { id: '', label: 'Todo' },
    ...(this.category()
      ? []
      : ITEM_CATEGORIES.map((id) => ({ id: id as string, label: ITEM_CATEGORY_LABELS[id] }))),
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
  protected readonly empty = computed(() => {
    if (this.q() || this.filter())
      return {
        title: 'Nada con estos filtros',
        text: 'Prueba con otra palabra o quita algún filtro.',
        first: false,
      };
    if (this.archived()) return { title: 'No hay nada archivado', text: '', first: false };
    if (this.category())
      return {
        title: 'Todavía no hay herramientas',
        text: 'Añade tijeras, azadas, mangueras, cajas… con cuántos hay y el mínimo que quieres tener.',
        first: true,
      };
    return {
      title: 'Todavía no hay artículos',
      text: 'Añade lo que guardas: abonos, gasóleo, cajas o lo que cosechas.',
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
  protected restore(i: ItemView) {
    return this.records.run('POST', `/items/${i.id}/restore`, `Recuperado: ${i.name}`);
  }
  protected detail(i: ItemView) {
    const lots = i.lots.length === 1 ? '1 lote' : `${i.lots.length} lotes`;
    return [
      !this.category() && ITEM_CATEGORY_LABELS[i.category],
      i.reserved && `${quantity(i.reserved, i.unit)} en pedidos`,
      i.min && `mínimo ${quantity(i.min, i.unit)}`,
      i.trackLots && i.lots.length && lots,
    ]
      .filter(Boolean)
      .join(', ');
  }
}
