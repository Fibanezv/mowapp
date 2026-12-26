import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemView, LotView, StockFigure, StockFlow } from '@mowapp/shared';
import { expiry, longDate, price, quantity, todayIso } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { inGroup } from '../core/stock';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { Split } from '../ui/split';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { StockMetrics } from '../widgets/stock-metrics';
import { Editors, free } from './editors';
import { MovementList } from './movement-list';
import { LOT_PAGES } from './place-tabs';

/** Ficha de un lote: de qué cosecha viene, cuánto queda y por dónde ha pasado. */
@Component({
  selector: 'mw-lot',
  imports: [Goods, Icon, MovementList, RouterLink, Split, State, StockMetrics, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/almacen/lotes"
      ><mw-icon name="left" [size]="18" />Lotes</a
    >
    @if (lot(); as l) {
      <section [attr.aria-label]="'Ficha del lote ' + l.code">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-goods
              class="rounded-plot size-12 shrink-0"
              close
              [item]="{ name: l.item, category: l.category, unit: l.unit, crop: l.crop, design: l.design }"
            />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">Lote {{ l.code }}</h1>
              <a
                class="-my-2 inline-flex min-h-11 items-center underline underline-offset-4"
                [routerLink]="['/almacen/articulos', l.itemId]"
                >{{ l.item }}</a
              >
            </div>
          </div>
          @if (session.can('stock.manage')) {
            <button class="btn btn-edit" (click)="editors.lot(l)">
              <mw-icon name="edit" [size]="18" />Editar lote
            </button>
          }
        </header>
        <mw-tabs label="Ficha del lote" [tabs]="tabs()" />
        @if (ver() === 'movimientos') {
          <section class="panel" aria-label="Historial de movimientos">
            <mw-movements [lotId]="l.id" />
          </section>
        } @else {
          <div class="mb-6 grid items-stretch gap-4 lg:grid-cols-[1.7fr_1fr]">
            <div class="grid min-w-0 content-start gap-4">
              <section class="panel p-5" aria-label="Existencias">
                <h2 class="title">Existencias</h2>
                <p class="figure mt-1 text-4xl">{{ quantity(l.quantity, l.unit) }}</p>
                <p class="text-ink-2 mt-1 mb-4">De {{ quantity(l.entered, l.unit) }} que entraron</p>
                @if (moves.hasValue()) {
                  <mw-split [parts]="parts()" />
                }
                @if (l.expiresAt) {
                  <p class="mt-4 font-medium" [class.text-danger]="l.quantity && expiry(l.expiresAt).warn">
                    {{ expiry(l.expiresAt).text }}
                  </p>
                }
              </section>
              <section class="panel p-5" aria-label="Origen">
                <h2 class="title mb-2">Origen</h2>
                <ul>
                  @for (o of l.origins; track o.activityId) {
                    <li class="border-line border-t">
                      <a
                        class="group flex min-h-14 items-center gap-3 py-2 leading-snug"
                        [routerLink]="['/campo/cosechas', o.activityId]"
                      >
                        <mw-icon class="text-ink-2" name="harvest" />
                        <span class="min-w-0 flex-1"
                          ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                            o.plotName
                          }}</span
                          ><span class="text-ink-2 text-sm"
                            >{{ o.crop ? o.crop + ', cosechado' : 'Cosechado' }} el
                            {{ longDate(o.date) }}</span
                          ></span
                        ><mw-icon class="text-ink-2" name="right" [size]="16" />
                      </a>
                    </li>
                  } @empty {
                    <li class="text-ink-2 border-line border-t py-2">No viene de una cosecha anotada.</li>
                  }
                </ul>
              </section>
            </div>
            <section class="panel p-5" aria-label="Datos del lote">
              <h2 class="title mb-2">Datos</h2>
              <dl class="text-sm">
                @for (f of facts(); track f[0]) {
                  <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                    <dt class="text-ink-2 shrink-0">{{ f[0] }}</dt>
                    <dd class="min-w-0 text-right font-medium break-words">{{ f[1] }}</dd>
                  </div>
                }
              </dl>
              @if (l.notes) {
                <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ l.notes }}</p>
              }
            </section>
          </div>
          @if (item.hasValue()) {
            <mw-stock-metrics
              fixed
              [group]="group()"
              [items]="now()"
              [itemId]="l.itemId"
              [lotId]="l.id"
              [from]="from() ?? ''"
              [to]="to() ?? ''"
              [link]="base() + '/movimientos'"
            />
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Lote</h1>
      @if (resource.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir este lote"
          action="Reintentar"
          (act)="resource.reload()"
        />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class LotPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<(typeof LOT_PAGES)[number]['id']>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly quantity = quantity;
  protected readonly longDate = longDate;
  protected readonly expiry = expiry;
  protected readonly resource = live<LotView>(() => `/api/v1/lots/${this.id()}`);
  protected readonly lot = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly item = live<ItemView>(() =>
    this.lot() ? `/api/v1/items/${this.lot()!.itemId}` : undefined,
  );
  /** Todo lo que se ha movido de él, desde el principio. */
  protected readonly moves = live<StockFigure[]>(
    () => `/api/v1/movements/figures?lotId=${this.id()}&from=2000-01-01&to=${todayIso()}`,
  );
  protected readonly base = computed(() => `/almacen/lotes/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...LOT_PAGES.map((p) => ({ path: `${this.base()}/${p.id}`, label: p.label })),
  ]);
  protected readonly group = computed(() =>
    inGroup(this.item.value()!.category, 'harvest') ? 'harvest' : 'material',
  );
  protected readonly now = computed(() => [{ ...this.item.value()!, quantity: this.lot()!.quantity }]);
  protected readonly parts = computed(() => {
    const l = this.lot()!;
    const out = (flow: StockFlow) =>
      +this.moves
        .value()!
        .filter((r) => r.flow === flow)
        .reduce((s, r) => s + r.quantity, 0)
        .toFixed(3);
    return [
      { name: l.reserved ? 'Libre' : 'Queda', value: free(l), tone: 'main' as const },
      { name: 'En pedidos', value: l.reserved, tone: 'rest' as const },
      { name: 'Vendido', value: out('sale'), tone: 'out' as const },
      {
        name: 'Usado en labores y otras salidas',
        value: out('work') + out('other'),
        tone: 'unknown' as const,
      },
    ].map((p) => ({ ...p, text: quantity(+p.value.toFixed(3), l.unit) }));
  });
  protected readonly facts = computed(() => {
    const l = this.lot()!;
    const cost = this.item.hasValue() ? this.item.value().unitCost : null;
    const rows: [string, string | null | false][] = [
      ['Código', l.code],
      ['Artículo', l.item],
      ['Desde', longDate(l.origins[0]?.date ?? l.createdAt)],
      ['Caducidad', l.expiresAt ? longDate(l.expiresAt) : 'Sin fecha'],
      ['Entró', quantity(l.entered, l.unit)],
      ['En pedidos', l.reserved ? quantity(l.reserved, l.unit) : null],
      ['Valor', cost !== null && price(+(cost * l.quantity).toFixed(2))],
    ];
    return rows.filter(([, value]) => value);
  });
}
