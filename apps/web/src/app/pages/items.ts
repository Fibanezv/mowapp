import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isLow, ITEM_CATEGORY_LABELS, type ItemCategory, type ItemView } from '@mowapp/shared';
import { num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { inGroup, type StockGroup } from '../core/stock';
import { stockYear } from '../core/stock-figures';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { MATERIAL_TABS, PRODUCT_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { Editors, free } from './editors';
import { PageTitle } from '../shell/page-title';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Cada artículo con sus datos: el material o los productos cosechados, según la ruta. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-items',
  imports: [Archived, Goods, Icon, PageTitle, RouterLink, Scene, State, Tabs],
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
        <ul class="grid gap-4 xl:grid-cols-2">
          @for (r of rows(); track r.item.id) {
            <li class="panel grid min-w-0 overflow-hidden sm:grid-cols-[9rem_minmax(0,1fr)]">
              <mw-goods class="h-24 sm:h-full" [item]="r.item" />
              <div class="flex min-w-0 flex-col p-4 sm:p-5">
                <div class="flex items-start justify-between gap-3">
                  <h2 class="title min-w-0 text-lg">
                    <a
                      class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                      [routerLink]="['/almacen/articulos', r.item.id]"
                      ><span class="min-w-0 break-words">{{ r.item.name }}</span
                      ><mw-icon class="shrink-0" name="right" [size]="18"
                    /></a>
                  </h2>
                  <p class="figure text-xl whitespace-nowrap">{{ quantity(r.item.quantity, r.item.unit) }}</p>
                </div>
                <p class="text-ink-2 text-sm">{{ r.detail }}</p>
                @if (r.low) {
                  <p class="text-danger text-sm font-semibold">Bajo mínimo</p>
                }
                <dl class="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  @for (f of r.facts; track f.label) {
                    <div>
                      <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                      <dd class="font-medium whitespace-nowrap tabular-nums">{{ f.text }}</dd>
                    </div>
                  }
                </dl>
                @if (canEdit()) {
                  <div class="mt-auto flex flex-wrap gap-2">
                    @if (archived()) {
                      <button
                        class="btn btn-quiet"
                        [attr.aria-label]="'Recuperar ' + r.item.name"
                        (click)="restore(r.item)"
                      >
                        <mw-icon name="undo" [size]="18" />Recuperar
                      </button>
                    } @else {
                      <button
                        class="btn btn-quiet"
                        [attr.aria-label]="'Entrada de ' + r.item.name"
                        (click)="editors.movement(r.item, 'entrada')"
                      >
                        Entrada
                      </button>
                      <button
                        class="btn btn-quiet"
                        [disabled]="!free(r.item)"
                        [attr.aria-label]="'Salida de ' + r.item.name"
                        (click)="editors.movement(r.item, 'salida')"
                      >
                        Salida
                      </button>
                      <button
                        class="btn btn-edit"
                        [attr.aria-label]="'Editar ' + r.item.name"
                        (click)="editors.item(r.item)"
                      >
                        <mw-icon name="edit" [size]="18" />Editar
                      </button>
                      <button
                        class="btn btn-archive"
                        [attr.aria-label]="'Archivar ' + r.item.name"
                        (click)="archive(r.item)"
                      >
                        <mw-icon name="archive" [size]="18" />Archivar
                      </button>
                    }
                  </div>
                }
              </div>
            </li>
          } @empty {
            <li class="panel p-5 xl:col-span-2">
              <mw-state [title]="empty().title" [text]="empty().text">
                @if (empty().first) {
                  <mw-scene [name]="group() === 'harvest' ? 'harvest' : 'store'" />
                }
              </mw-state>
            </li>
          }
        </ul>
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
  protected readonly quantity = quantity;
  protected readonly free = free;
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
    const moves = this.year.shown()?.rows ?? [];
    return this.items()
      .filter(
        (i) =>
          (!filter || (filter === 'low' ? isLow(i) : i.category === filter)) &&
          words.every((w) => plain(`${i.name} ${i.crop ?? ''}`).includes(w)),
      )
      .map((item) => {
        const own = moves.filter((r) => r.itemId === item.id);
        const sum = (rows: typeof own) => {
          if (!this.year.shown()) return this.year.failed() ? '–' : '…';
          const total = +rows.reduce((s, r) => s + r.quantity, 0).toFixed(3);
          return total ? quantity(total, item.unit) : '–';
        };
        return {
          item,
          low: isLow(item),
          detail: [ITEM_CATEGORY_LABELS[item.category], item.crop].filter(Boolean).join(', '),
          facts: [
            { label: 'Entradas', text: sum(own.filter((r) => r.flow === 'in')) },
            { label: 'Salidas', text: sum(own.filter((r) => r.flow !== 'in')) },
            { label: 'Mínimo', text: item.min ? quantity(item.min, item.unit) : 'Sin aviso' },
            ...(item.reserved ? [{ label: 'En pedidos', text: quantity(item.reserved, item.unit) }] : []),
            ...(item.trackLots ? [{ label: 'Lotes', text: num(item.lots.length) }] : []),
            ...(item.unitCost !== null
              ? [{ label: 'Valor', text: price(+(item.unitCost * item.quantity).toFixed(2)) }]
              : []),
          ],
        };
      });
  });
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
