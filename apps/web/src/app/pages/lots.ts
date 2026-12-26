import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import type { ItemView, LotView, Page } from '@mowapp/shared';
import { everything } from '../core/sheet';
import { chosen, Filters } from '../ui/filters';
import { expiry, longDate, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { type Column, DataTable } from '../ui/data-table';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { LOT_TABS, Tabs } from '../ui/tabs';
import { PageTitle } from '../shell/page-title';

/** Los lotes se crean al entrar el producto; aquí se buscan y se abren. */
@Component({
  selector: 'mw-lots-page',
  imports: [Filters, DataTable, PageTitle, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Lotes</h1></header>
    <mw-tabs label="Lotes" [tabs]="tabs" />
    <mw-filters class="mb-4" [count]="chosen(itemId(), state() === 'all')">
      <label search class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Código o artículo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <label class="basis-52"
        ><span class="mb-1 block text-sm font-semibold">Artículo</span>
        <select class="field" (change)="filter({ itemId: value($event) })">
          <option value="">Todos</option>
          @for (i of tracked(); track i.id) {
            <option [value]="i.id" [selected]="i.id === itemId()">{{ i.name }}</option>
          }
        </select>
      </label>
      <div class="flex flex-wrap gap-1" role="group" aria-label="Mostrar">
        @for (s of states; track s.id) {
          <button
            class="rounded-plot min-h-11 px-3 font-medium"
            [class]="(state() ?? 'stock') === s.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
            [attr.aria-pressed]="(state() ?? 'stock') === s.id"
            (click)="filter({ state: s.id })"
          >
            {{ s.label }}
          </button>
        }
      </div>
    </mw-filters>
    @if (first()) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay lotes"
        text="Se crean al entrar en el almacén un artículo que se guarda por lotes."
      >
        <mw-scene name="harvest" />
      </mw-state>
    } @else {
      <mw-table
        [file]="'Lotes'"
        [every]="every"
        class="panel"
        caption="Lotes"
        openLabel="Ver ficha"
        [columns]="columns"
        [page]="data()"
        [busy]="list.isLoading()"
        [empty]="bare() ? 'No quedan existencias en ningún lote' : ''"
        [failed]="list.status() === 'error'"
        [editable]="always"
        (edit)="open($event)"
        (go)="go($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class LotsPage {
  protected readonly chosen = chosen;
  readonly q = input<string>();
  readonly itemId = input<string>();
  readonly state = input<string>();
  readonly page = input<string>();
  private readonly router = inject(Router);
  protected readonly tabs = LOT_TABS;
  protected readonly always = () => true;
  protected readonly states = [
    { id: 'stock', label: 'Con existencias' },
    { id: 'all', label: 'Todos' },
  ];
  protected readonly columns: Column<LotView>[] = [
    { label: 'Lote', text: (l) => l.code },
    { label: 'Artículo', text: (l) => l.item },
    { label: 'Origen', text: (l) => [...new Set(l.origins.map((o) => o.plotName))].join(', ') || '–' },
    { label: 'Desde', text: (l) => longDate(l.origins[0]?.date ?? l.createdAt) },
    {
      label: 'Caducidad',
      text: (l) => (l.expiresAt ? expiry(l.expiresAt).text : '–'),
      tag: (l) => (l.quantity && l.expiresAt && expiry(l.expiresAt).warn ? 'warn' : null),
      raw: (l) => l.expiresAt,
    },
    { label: 'Entró', numeric: true, text: (l) => quantity(l.entered, l.unit) },
    { label: 'Queda', numeric: true, text: (l) => quantity(l.quantity, l.unit) },
  ];

  private readonly items = live<ItemView[]>(() => '/api/v1/items');
  protected readonly tracked = computed(() =>
    this.items.hasValue() ? this.items.value().filter((i) => i.trackLots) : [],
  );
  private readonly params = computed(() => {
    const params: Record<string, string> = {};
    for (const key of ['q', 'itemId', 'state', 'page'] as const) {
      const value = this[key]();
      if (value) params[key] = value;
    }
    return params;
  });
  protected readonly list = live<Page<LotView>>(() => ({ url: '/api/v1/lots', params: this.params() }));
  private readonly records = inject(Records);
  protected readonly every = () => everything<LotView>(this.records, '/lots', { ...this.params() });
  protected readonly data = linkedSignal<Page<LotView> | null, Page<LotView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  /** Sin nada que enseñar y sin buscar nada. */
  protected readonly bare = computed(
    () => this.list.hasValue() && !this.list.value().total && !this.q() && !this.itemId(),
  );
  /** De entrada solo salen los que tienen existencias: puede haber otros ya gastados. */
  private readonly anyLot = live<Page<LotView>>(() =>
    this.bare() ? { url: '/api/v1/lots', params: { state: 'all' } } : undefined,
  );
  protected readonly first = computed(
    () => this.bare() && this.anyLot.hasValue() && !this.anyLot.value().total,
  );

  private timer?: ReturnType<typeof setTimeout>;
  protected search(event: Event) {
    const q = this.value(event).trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected value(event: Event) {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
  protected filter(change: Record<string, string>, replaceUrl = false) {
    const clean = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], {
      queryParams: { ...clean, page: null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
  protected go(page: number) {
    void this.router.navigate([], { queryParams: { page }, queryParamsHandling: 'merge' });
  }
  protected open(lot: LotView) {
    void this.router.navigate(['/almacen/lotes', lot.id]);
  }
}
