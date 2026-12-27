import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type GoodsDesign, isLow, type ItemView, type LotView, type Page } from '@mowapp/shared';
import { num } from '../core/format';
import { live } from '../core/records';
import { type Good, goodsKind } from '../art/goods';
import { inGroup } from '../core/stock';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { STOCK_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { StockMetrics } from '../widgets/stock-metrics';
import { ItemList } from './item-list';
import { MovementList } from './movement-list';
import { PageTitle } from '../shell/page-title';

const drawn = (...designs: GoodsDesign[]) =>
  designs.map((design): Good => ({ name: '', category: 'cosecha', unit: 'kg', crop: null, design }));
/** Lo que enseñan las tarjetas mientras no hay nada guardado. */
const SAMPLES = {
  products: drawn('cajas-verdura', 'cajas-rojo', 'cajas-dorado'),
  lots: drawn('carton'),
  material: drawn('herramientas', 'sacos', 'bidones'),
};

/** Todo lo que tiene la empresa guardado: entradas a sus páginas, movimiento y existencias. */
@Component({
  selector: 'mw-stock-summary',
  imports: [
    Goods,
    Icon,
    ItemList,
    MovementList,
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
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Almacén</h1></header>
    <mw-tabs label="Almacén" [tabs]="tabs" />
    @if (ready()) {
      <nav class="mb-4 grid gap-4 sm:grid-cols-3" aria-label="Páginas de Almacén">
        @for (a of accesses(); track a.link) {
          <a class="panel group flex min-w-0 flex-col overflow-hidden" [routerLink]="a.link">
            <span class="border-line flex h-24 items-stretch border-b bg-(--land) sm:h-28" aria-hidden="true">
              @switch (a.link) {
                @case ('/almacen/productos') {
                  @for (i of products().slice(0, 4); track i.id) {
                    <mw-goods class="min-w-0 flex-1" [item]="i" />
                  } @empty {
                    @for (g of samples.products; track g.design) {
                      <mw-goods class="min-w-0 flex-1" [item]="g" />
                    }
                  }
                }
                @case ('/almacen/material') {
                  @for (i of kinds(); track i.id) {
                    <mw-goods class="min-w-0 flex-1" [item]="i" />
                  } @empty {
                    @for (g of samples.material; track g.design) {
                      <mw-goods class="min-w-0 flex-1" [item]="g" />
                    }
                  }
                }
                @default {
                  @for (i of lotted(); track i.id) {
                    <mw-goods class="min-w-0 flex-1" [item]="i" />
                  } @empty {
                    @for (g of samples.lots; track g.design) {
                      <mw-goods class="min-w-0 flex-1" [item]="g" />
                    }
                  }
                }
              }
            </span>
            <span class="flex flex-1 items-center gap-3 px-4 py-3 sm:px-5">
              <span class="figure text-3xl">{{ a.value }}</span>
              <span class="min-w-0 flex-1 leading-snug"
                ><span class="block font-semibold underline-offset-4 group-hover:underline">{{
                  a.label
                }}</span
                ><span class="text-ink-2 block text-sm">{{ a.note }}</span></span
              >
              <mw-icon class="text-ink-2" name="right" [size]="18" />
            </span>
          </a>
        }
      </nav>
      @if (items.value()!.length) {
        <mw-stock-metrics
          class="mb-4"
          [items]="items.value()!"
          [itemId]="itemId() ?? ''"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
        />
        <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
          <mw-tile title="Lo que hay" link="/almacen/detalle">
            <div class="grid gap-x-10 gap-y-5 2xl:grid-cols-2">
              @for (g of stock(); track g.name) {
                <section [attr.aria-label]="g.name">
                  <h3 class="text-ink-2 pb-2 text-sm font-semibold">{{ g.name }}</h3>
                  <mw-item-list [items]="g.items" />
                  @if (g.more) {
                    <a
                      class="flex min-h-11 items-center font-medium underline underline-offset-4"
                      [routerLink]="g.link"
                      >Ver {{ g.more }} más</a
                    >
                  }
                </section>
              }
            </div>
          </mw-tile>
          <div class="grid min-w-0 gap-4">
            <section class="panel" aria-label="Últimos movimientos">
              <h2 class="title border-line border-b">
                <a
                  class="flex min-h-14 items-center px-5 underline-offset-4 hover:underline"
                  routerLink="/almacen/movimientos"
                  >Últimos movimientos</a
                >
              </h2>
              <mw-movements brief />
            </section>
          </div>
        </div>
      } @else {
        <mw-state
          class="panel p-5"
          title="Todavía no hay nada guardado"
          text="Añade material o un producto de tus cosechas y verás aquí lo que hay, lo que entra y lo que sale."
        >
          <mw-scene name="store" />
        </mw-state>
      }
    } @else if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido cargar el almacén"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="items.reload(); lots.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class StockSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly itemId = input<string>();
  protected readonly tabs = STOCK_TABS;
  protected readonly samples = SAMPLES;
  protected readonly items = live<ItemView[]>(() => '/api/v1/items');
  protected readonly lots = live<Page<LotView>>(() => '/api/v1/lots?pageSize=100');
  protected readonly ready = computed(() => this.items.hasValue() && this.lots.hasValue());
  protected readonly failed = computed(
    () => !this.ready() && [this.items, this.lots].some((r) => r.status() === 'error'),
  );

  protected readonly products = computed(() => this.items.value()!.filter((i) => i.category === 'cosecha'));
  /** Uno de cada dibujo, para que se vea qué clase de cosas hay. */
  protected readonly kinds = computed(() => {
    const all = this.items.value()!.filter((i) => inGroup(i.category, 'material'));
    return [...new Map(all.map((i) => [goodsKind(i), i])).values()];
  });
  protected readonly lotted = computed(() => {
    const own = new Set(this.lots.value()!.items.map((l) => l.itemId));
    return this.items
      .value()!
      .filter((i) => own.has(i.id))
      .slice(0, 3);
  });
  protected readonly accesses = computed(() => {
    const items = this.items.value()!;
    const material = items.filter((i) => inGroup(i.category, 'material'));
    const products = this.products();
    const short = products.filter(isLow).length;
    const low = material.filter(isLow).length;
    const lots = this.lots.value()!;
    return [
      {
        label: 'Productos',
        value: num(products.length),
        note: short ? `${num(short)} bajo mínimo` : 'De tus cosechas',
        link: '/almacen/productos',
      },
      {
        label: 'Lotes',
        value: num(lots.total),
        note: 'Con existencias',
        link: '/almacen/lotes',
      },
      {
        label: 'Materiales',
        value: num(material.length),
        note: low ? `${num(low)} bajo mínimo` : 'Consumibles y herramientas',
        link: '/almacen/material',
      },
    ];
  });
  protected readonly stock = computed(() =>
    (
      [
        ['Productos', 'cosecha', '/almacen/productos/detalle'],
        ['Consumibles', 'insumo', '/almacen/material/detalle'],
        ['Herramientas', 'material', '/almacen/material/detalle'],
      ] as const
    ).flatMap(([name, category, link]) => {
      const own = this.items.value()!.filter((i) => i.category === category);
      const items = own.slice(0, 8);
      return own.length ? [{ name, items, more: own.length - items.length, link }] : [];
    }),
  );
}
