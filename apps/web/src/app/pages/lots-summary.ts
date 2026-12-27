import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemView, LotView, Page } from '@mowapp/shared';
import { dayDiff, expiry, longDate, quantity } from '../core/format';
import { live } from '../core/records';
import { Shares } from '../ui/shares';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { LOT_TABS, Tabs } from '../ui/tabs';
import { Tag, type Tone } from '../ui/tag';
import { topParts } from '../core/shares';
import { Tile } from '../ui/tile';
import { StockMetrics } from '../widgets/stock-metrics';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** Los lotes que tienen algo, de dónde vienen y cuándo caducan. */
@Component({
  selector: 'mw-lots-summary',
  imports: [Shares, Listing, PageTitle, Scene, State, StockMetrics, Tabs, Tag, Tile, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Lotes</h1></header>
    <mw-tabs label="Lotes" [tabs]="tabs" />
    @if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los lotes"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="lots.reload(); items.reload()"
      />
    } @else if (!lots.hasValue() || !items.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!lots.value().total) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay lotes"
        text="Se crean al entrar en el almacén un artículo que se guarda por lotes."
      >
        <mw-scene name="harvest" />
      </mw-state>
    } @else if (onlyList()) {
      <mw-listing title="Listado de lotes" label="Lotes con existencias" [items]="cards()" />
    } @else {
      <mw-stock-metrics
        class="mb-4"
        lots
        group="harvest"
        [items]="tracked()"
        [itemId]="itemId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid gap-4">
        <mw-tile title="De dónde viene lo que queda">
          @if (origins().length) {
            <mw-shares single="Todo de" [items]="origins()" />
          } @else {
            <p class="text-ink-2">No quedan existencias en ningún lote.</p>
          }
        </mw-tile>
        @if (ends().length) {
          <mw-tile title="Caducidades" [note]="undated()">
            <ul class="grid gap-x-10 lg:grid-cols-2">
              @for (e of ends(); track e.id) {
                <li class="border-line border-t">
                  <a
                    class="group flex min-h-13 items-center justify-between gap-3 py-2"
                    [routerLink]="['/almacen/lotes', e.id]"
                    ><span class="min-w-0 leading-snug"
                      ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                        e.code
                      }}</span
                      ><span class="text-ink-2 text-sm">{{ e.detail }}</span></span
                    ><span class="text-right"
                      ><mw-tag [tone]="e.tone">{{ e.left }}</mw-tag
                      ><span class="text-ink-2 block text-sm whitespace-nowrap">{{ e.date }}</span></span
                    ></a
                  >
                </li>
              }
            </ul>
          </mw-tile>
        }
      </div>
    }
  `,
})
export class LotsSummaryPage {
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
  readonly from = input<string>();
  readonly to = input<string>();
  readonly itemId = input<string>();
  protected readonly tabs = LOT_TABS;
  protected readonly lots = live<Page<LotView>>(() => '/api/v1/lots?state=all&pageSize=100');
  protected readonly items = live<ItemView[]>(() => '/api/v1/items');
  protected readonly failed = computed(() => [this.lots, this.items].some((r) => r.status() === 'error'));
  /** Primero los que antes caducan. */
  protected readonly stocked = computed(() =>
    this.lots
      .value()!
      .items.filter((l) => l.quantity)
      .sort((a, b) => (a.expiresAt ?? '9').localeCompare(b.expiresAt ?? '9') || a.code.localeCompare(b.code)),
  );
  /** Los que caducan, del más próximo al más lejano. */
  protected readonly ends = computed(() =>
    this.stocked()
      .filter((l) => l.expiresAt)
      .slice(0, 8)
      .map((l) => {
        const days = dayDiff(l.expiresAt!);
        return {
          id: l.id,
          code: l.code,
          detail: `${l.item}, ${quantity(l.quantity, l.unit)}`,
          date: longDate(l.expiresAt!),
          left: days < 0 ? 'Caducado' : !days ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`,
          tone: (days < 0 ? 'warn' : days <= 30 ? 'wait' : 'idle') as Tone,
        };
      }),
  );
  protected readonly undated = computed(() => {
    const n = this.stocked().filter((l) => !l.expiresAt).length;
    return n ? `${n} ${n === 1 ? 'lote' : 'lotes'} sin fecha` : '';
  });
  protected readonly cards = computed(() =>
    this.stocked().map((lot): ListItem => {
      const end = lot.expiresAt ? expiry(lot.expiresAt) : null;
      const plots = [...new Set(lot.origins.map((o) => o.plotName))].join(', ');
      return {
        id: lot.id,
        name: lot.code,
        link: ['/almacen/lotes', lot.id],
        detail: `${lot.item}, ${plots || `desde el ${longDate(lot.createdAt)}`}`,
        ...(end && { more: end.text, warn: end.warn }),
        value: quantity(lot.quantity, lot.unit),
        note: `de ${quantity(lot.entered, lot.unit)}`,
        art: { goods: [{ ...lot, name: lot.item }] },
      };
    }),
  );
  protected readonly tracked = computed(() => this.items.value()!.filter((i) => i.trackLots));
  /** Lo que se cosecha: lo demás no tiene por qué venir de una cosecha. */
  private readonly products = computed(
    () => new Set(this.items.value()!.flatMap((i) => (i.category === 'cosecha' ? [i.id] : []))),
  );
  /** De cada artículo, las parcelas de sus lotes. Un lote de varias parcelas va con todas juntas. */
  protected readonly origins = computed(() => {
    const items = new Map<string, { unit: string; plots: Map<string, { n: number; lots: number }> }>();
    for (const l of this.stocked()) {
      const item = items.get(l.item) ?? { unit: l.unit, plots: new Map() };
      const name = [...new Set(l.origins.map((o) => o.plotName))].join(' y ') || 'Sin cosecha anotada';
      const plot = item.plots.get(name) ?? { n: 0, lots: 0 };
      item.plots.set(name, { n: plot.n + l.quantity, lots: plot.lots + 1 });
      items.set(l.item, item);
    }
    return [...items].map(([name, { unit, plots }]) => {
      const write = (n: number) => quantity(+n.toFixed(3), unit);
      const parts = [...plots]
        .map(([plot, p]) => ({
          name: plot,
          value: p.n,
          text: `${write(p.n)} en ${p.lots === 1 ? 'un lote' : `${p.lots} lotes`}`,
        }))
        .sort((a, b) => b.value - a.value);
      return {
        id: name,
        name,
        total: write(parts.reduce((s, p) => s + p.value, 0)),
        parts: topParts(parts, 4, write),
      };
    });
  });
}
