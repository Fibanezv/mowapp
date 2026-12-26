import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  isLow,
  ITEM_CATEGORY_LABELS,
  type ItemView,
  type LotView,
  type MovementView,
  type Page,
} from '@mowapp/shared';
import { longDate, num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { inGroup } from '../core/stock';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { StockMetrics } from '../widgets/stock-metrics';
import { Editors, free } from './editors';
import { LotCards } from './lot-cards';
import { MovementList } from './movement-list';
import { ITEM_PAGES } from './place-tabs';

/** Ficha de un artículo, con las mismas piezas que las de Campo. */
@Component({
  selector: 'mw-stock-item',
  imports: [Goods, Icon, LotCards, MovementList, RouterLink, State, StockMetrics, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      [routerLink]="home().path"
      ><mw-icon name="left" [size]="18" />{{ home().label }}</a
    >
    @if (item(); as i) {
      <section [attr.aria-label]="'Ficha de ' + i.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-goods class="rounded-plot size-12 shrink-0" close [item]="i" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ i.name }}</h1>
              <p class="text-ink-2">{{ subtitle() }}</p>
            </div>
          </div>
          @if (canEdit()) {
            <div class="flex flex-wrap gap-2">
              @if (i.archived) {
                <button class="btn btn-primary" (click)="restore(i)">
                  <mw-icon name="undo" [size]="18" />Recuperar
                </button>
              } @else {
                <button class="btn btn-edit" (click)="edit(i)">
                  <mw-icon name="edit" [size]="18" />Editar artículo
                </button>
                <button class="btn btn-archive" (click)="archive(i)">
                  <mw-icon name="archive" [size]="18" />Archivar
                </button>
              }
            </div>
          }
        </header>
        <mw-tabs label="Ficha del artículo" [tabs]="tabs()" />
        @switch (ver()) {
          @case (undefined) {
            <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
              <section
                class="panel grid overflow-hidden sm:grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)]"
                aria-label="Existencias"
              >
                <mw-goods class="h-28 sm:h-full" [item]="i" />
                <div class="flex min-w-0 flex-col">
                  <div class="flex-1 p-5">
                    <h2 class="title">Existencias</h2>
                    <p class="figure mt-1 text-4xl">{{ quantity(i.quantity, i.unit) }}</p>
                    @if (low()) {
                      <p class="text-danger mt-1 font-semibold">
                        Por debajo del mínimo de {{ quantity(i.min, i.unit) }}
                      </p>
                    }
                    <dl class="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                      @for (f of status(); track f[0]) {
                        <div class="min-w-0">
                          <dt class="text-ink-2 text-sm">{{ f[0] }}</dt>
                          <dd class="font-medium tabular-nums">{{ f[1] }}</dd>
                        </div>
                      }
                    </dl>
                  </div>
                  @if (canEdit() && !i.archived) {
                    <div class="border-line divide-line grid grid-cols-3 divide-x border-t">
                      <button class="stock-action" (click)="editors.movement(i, 'entrada')">
                        <mw-icon class="text-primary" name="plus" [size]="18" />Entrada
                      </button>
                      <button
                        class="stock-action"
                        [disabled]="!free(i)"
                        (click)="editors.movement(i, 'salida')"
                      >
                        <mw-icon class="text-primary" name="minus" [size]="18" />Salida
                      </button>
                      <button
                        class="stock-action"
                        aria-label="Corregir existencias"
                        [disabled]="i.trackLots && !i.lots.length"
                        (click)="editors.movement(i, 'ajuste')"
                      >
                        <mw-icon class="text-primary" name="edit" [size]="18" />Corregir
                      </button>
                    </div>
                  }
                </div>
              </section>
              <section class="panel p-5" aria-label="Datos del artículo">
                <h2 class="title mb-2">Datos</h2>
                <dl class="text-sm">
                  @for (f of facts(); track f[0]) {
                    <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                      <dt class="text-ink-2 shrink-0">{{ f[0] }}</dt>
                      <dd class="min-w-0 text-right font-medium break-words">{{ f[1] }}</dd>
                    </div>
                  }
                </dl>
                @if (i.notes) {
                  <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ i.notes }}</p>
                }
              </section>
            </div>
            @if (i.lots.length && lots.hasValue()) {
              <h2 class="title mb-3 text-lg">Lotes con existencias</h2>
              <mw-lot-cards class="mb-6" label="Lotes con existencias" [lots]="lots.value().items" />
            }
            <mw-stock-metrics
              fixed
              [group]="group()"
              [items]="[i]"
              [itemId]="i.id"
              [from]="from() ?? ''"
              [to]="to() ?? ''"
              [link]="base() + '/movimientos'"
            />
          }
          @case ('lotes') {
            @if (every.status() === 'error') {
              <mw-state
                class="panel p-5"
                kind="error"
                title="No se han podido cargar los lotes"
                action="Reintentar"
                (act)="every.reload()"
              />
            } @else if (!every.hasValue()) {
              <mw-state class="panel p-5" kind="loading" />
            } @else {
              <ul class="panel" aria-label="Lotes">
                @for (l of every.value().items; track l.id) {
                  <li class="border-line border-b last:border-0">
                    <a
                      class="group flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3"
                      [routerLink]="['/almacen/lotes', l.id]"
                    >
                      <span class="min-w-0 basis-56 font-medium underline-offset-4 group-hover:underline"
                        >{{ l.code
                        }}<span class="text-ink-2 block text-sm font-normal">{{ origin(l) }}</span></span
                      >
                      <span class="bg-sunken h-2.5 min-w-24 flex-1 rounded-[3px]" aria-hidden="true"
                        ><span
                          class="block h-full rounded-[3px]"
                          style="background: var(--material)"
                          [style.width.%]="l.entered ? (l.quantity / l.entered) * 100 : 0"
                        ></span
                      ></span>
                      <span class="text-right whitespace-nowrap tabular-nums"
                        ><span class="font-medium">{{
                          l.quantity ? quantity(l.quantity, l.unit) : 'Agotado'
                        }}</span
                        ><span class="text-ink-2 text-sm"> de {{ quantity(l.entered, l.unit) }}</span></span
                      >
                    </a>
                  </li>
                } @empty {
                  <li class="p-5">
                    <mw-state
                      [title]="i.trackLots ? 'Todavía no hay lotes' : 'Este artículo no va por lotes'"
                    />
                  </li>
                }
              </ul>
            }
          }
          @case ('movimientos') {
            <section class="panel" aria-label="Historial de movimientos">
              <mw-movements [itemId]="i.id" />
            </section>
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Artículo</h1>
      @if (resource.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir este artículo"
          text="Puede que se haya eliminado o que falle la conexión."
          action="Reintentar"
          (act)="resource.reload()"
        />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class StockItemPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<(typeof ITEM_PAGES)[number]['id']>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly quantity = quantity;
  protected readonly free = free;
  protected readonly resource = live<ItemView>(() => `/api/v1/items/${this.id()}`);
  protected readonly item = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly lots = live<Page<LotView>>(() =>
    this.item()?.trackLots ? `/api/v1/lots?itemId=${this.id()}` : undefined,
  );
  protected readonly every = live<Page<LotView>>(() =>
    this.ver() === 'lotes' ? `/api/v1/lots?itemId=${this.id()}&state=all&pageSize=100` : undefined,
  );
  private readonly last = live<Page<MovementView>>(() => `/api/v1/movements?itemId=${this.id()}&pageSize=1`);
  protected readonly low = computed(() => !!this.item() && isLow(this.item()!));
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly group = computed(() =>
    inGroup(this.item()?.category ?? 'insumo', 'harvest') ? 'harvest' : 'material',
  );
  /** De dónde cuelga: los productos cosechados, de Productos; lo demás, de Material. */
  protected readonly home = computed(() => {
    if (!this.item()) return { path: '/almacen', label: 'Almacén' };
    return this.group() === 'harvest'
      ? { path: '/almacen/productos', label: 'Productos' }
      : { path: '/almacen/material', label: 'Materiales' };
  });
  protected readonly base = computed(() => `/almacen/articulos/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...ITEM_PAGES.filter((p) => p.id !== 'lotes' || this.item()?.trackLots).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);
  protected readonly subtitle = computed(() => {
    const i = this.item()!;
    return [ITEM_CATEGORY_LABELS[i.category], i.crop, i.archived && 'archivado'].filter(Boolean).join(', ');
  });
  /** Lo que hace falta saber antes de sacar o meter algo. */
  protected readonly status = computed(() => {
    const i = this.item()!;
    const last = this.last.hasValue() ? this.last.value().items[0] : null;
    const rows: [string, string][] = [];
    if (i.reserved)
      rows.push(['Libre', quantity(free(i), i.unit)], ['En pedidos', quantity(i.reserved, i.unit)]);
    rows.push(['Mínimo', i.min ? quantity(i.min, i.unit) : 'Sin aviso']);
    if (last)
      rows.push([
        'Último movimiento',
        `${last.delta > 0 ? '+' : '−'}${quantity(Math.abs(last.delta), i.unit)}, ${longDate(last.date)}`,
      ]);
    return rows;
  });
  protected readonly facts = computed(() => {
    const i = this.item()!;
    const rows: [string, string | null | false][] = [
      ['Tipo', ITEM_CATEGORY_LABELS[i.category]],
      ['Cultivo', i.crop],
      ['Unidad', i.unit],
      ['Coste medio', i.unitCost !== null && `${price(i.unitCost)} por ${i.unit}`],
      ['Valor', i.unitCost !== null && price(+(i.unitCost * i.quantity).toFixed(2))],
      ['Lotes con existencias', i.trackLots ? num(i.lots.length) : 'No va por lotes'],
    ];
    return rows.filter(([, value]) => value);
  });

  protected origin(l: LotView) {
    return [...new Set(l.origins.map((o) => o.plotName))].join(', ') || 'Sin cosecha anotada';
  }
  protected async edit(i: ItemView) {
    if (!(await this.editors.item(i))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<ItemView[]>('/items').catch(() => null);
    if (left && !left.some((o) => o.id === i.id)) await this.router.navigate([this.home().path]);
  }
  protected async archive(i: ItemView) {
    const { path } = this.home();
    if (await this.records.archive(`/items/${i.id}`, i.name)) await this.router.navigate([path]);
  }
  protected restore(i: ItemView) {
    return this.records.run('POST', `/items/${i.id}/restore`, `Recuperado: ${i.name}`);
  }
}
