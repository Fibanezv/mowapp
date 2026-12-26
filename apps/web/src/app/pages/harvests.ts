import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import type { ActivityView, Page } from '@mowapp/shared';
import { everything } from '../core/sheet';
import { chosen, Filters } from '../ui/filters';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { DateRange } from '../ui/date-range';
import { DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { HARVEST_TABS, Tabs } from '../ui/tabs';
import { CropPicker } from '../widgets/crop';
import { PlacePicker } from '../widgets/place';
import { HARVEST_COLUMNS } from './activity-list';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

/** Todas las cosechas anotadas. Los filtros viven en la dirección, como en las labores. */
@Component({
  selector: 'mw-harvests',
  imports: [Filters, CropPicker, DataTable, DateRange, Icon, PageTitle, PlacePicker, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Cosechas</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity(undefined, { kind: 'cosecha' })">
          <mw-icon name="plus" />Anotar cosecha
        </button>
      }
    </header>
    <mw-tabs label="Cosechas" [tabs]="tabs" />
    <mw-filters class="mb-4" [count]="chosen(farmId(), plotId(), cropId(), from() || to())">
      <label search class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Nota, parcela o cultivo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <mw-place [farmId]="farmId() ?? ''" [plotId]="plotId() ?? ''" (changed)="filter({ ...$event })" />
      <mw-crop [cropId]="cropId() ?? ''" (changed)="filter({ cropId: $event })" />
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
    </mw-filters>
    @if (first()) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay cosechas"
        text="Cuando anotes la primera aparecerá aquí, con su parcela y su cantidad."
      >
        <mw-scene name="harvest" />
      </mw-state>
    } @else {
      <mw-table
        [file]="'Cosechas'"
        [every]="every"
        class="panel"
        caption="Cosechas anotadas"
        [columns]="columns"
        [page]="data()"
        [sort]="sort() ?? '-date'"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="always"
        openLabel="Ver la ficha"
        (edit)="open($event)"
        (sortChange)="filter({ sort: $event })"
        (go)="go($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class HarvestsPage {
  protected readonly chosen = chosen;
  protected readonly editors = inject(Editors);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly tabs = HARVEST_TABS;
  protected readonly always = () => true;
  readonly q = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly cropId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  private readonly params = computed(() => {
    const params: Record<string, string> = { kind: 'cosecha' };
    for (const key of ['q', 'farmId', 'plotId', 'cropId', 'from', 'to', 'sort', 'page'] as const) {
      const value = this[key]();
      if (value) params[key] = value;
    }
    return params;
  });
  protected readonly list = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: this.params(),
  }));
  private readonly records = inject(Records);
  protected readonly every = () =>
    everything<ActivityView>(this.records, '/activities', { ...this.params() });
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<ActivityView> | null, Page<ActivityView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  /** No hay ninguna cosecha, ni siquiera sin filtros. */
  protected readonly first = computed(
    () =>
      this.list.hasValue() &&
      !this.list.value().total &&
      ![this.q(), this.farmId(), this.plotId(), this.cropId(), this.from(), this.to()].some(Boolean),
  );
  protected readonly columns = HARVEST_COLUMNS;

  private timer?: ReturnType<typeof setTimeout>;
  protected search(e: Event) {
    const q = (e.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected filter(change: Record<string, string>, replaceUrl = false) {
    const clean = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], {
      queryParams: { ...clean, page: null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
  protected open(a: ActivityView) {
    void this.router.navigate(['/campo/cosechas', a.id]);
  }
  protected go(page: number) {
    void this.router.navigate([], { queryParams: { page }, queryParamsHandling: 'merge' });
  }
}
