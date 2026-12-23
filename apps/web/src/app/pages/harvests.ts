import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import type { ActivityView, Page } from '@mowapp/shared';
import { longDate, num } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { DateRange } from '../ui/date-range';
import { type Column, DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { HARVEST_TABS, Tabs } from '../ui/tabs';
import { PlacePicker } from '../widgets/place';
import { Editors } from './editors';

/** Todas las cosechas anotadas. Los filtros viven en la dirección, como en las labores. */
@Component({
  selector: 'mw-harvests',
  imports: [DataTable, DateRange, Icon, PlacePicker, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Cosechas</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity(undefined, { kind: 'cosecha' })">
          <mw-icon name="plus" />Anotar cosecha
        </button>
      }
    </header>
    <mw-tabs label="Cosechas" [tabs]="tabs" />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-64 max-sm:w-full max-sm:basis-full"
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
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
    </div>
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
        class="panel"
        caption="Cosechas anotadas"
        [columns]="columns"
        [page]="data()"
        [sort]="sort() ?? '-date'"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="canEdit"
        (edit)="editors.activity($event)"
        (sortChange)="filter({ sort: $event })"
        (go)="go($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class HarvestsPage {
  protected readonly editors = inject(Editors);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly tabs = HARVEST_TABS;
  protected readonly canEdit = (a: ActivityView) => a.editable;
  readonly q = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  protected readonly list = live<Page<ActivityView>>(() => {
    const params: Record<string, string> = { kind: 'cosecha' };
    for (const key of ['q', 'farmId', 'plotId', 'from', 'to', 'sort', 'page'] as const) {
      const value = this[key]();
      if (value) params[key] = value;
    }
    return { url: '/api/v1/activities', params };
  });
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
      ![this.q(), this.farmId(), this.plotId(), this.from(), this.to()].some(Boolean),
  );
  protected readonly columns: Column<ActivityView>[] = [
    { label: 'Cultivo', text: (a) => a.crop ?? 'Cosecha' },
    { label: 'Parcela', sort: 'plot', text: (a) => a.plotName },
    { label: 'Fecha', sort: 'date', text: (a) => longDate(a.date) },
    { label: 'Calidad', text: (a) => a.quality ?? '–' },
    { label: 'Destino', text: (a) => a.destination ?? '–' },
    {
      label: 'Cantidad',
      numeric: true,
      text: (a) => (a.quantity ? `${num(a.quantity)} ${a.unit ?? ''}` : '–'),
    },
    {
      label: 'En almacén',
      numeric: true,
      text: (a) =>
        !a.stored ? 'No' : a.stored === a.quantity ? 'Entera' : `${num(a.stored, 3)} ${a.unit ?? ''}`,
    },
  ];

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
  protected go(page: number) {
    void this.router.navigate([], { queryParams: { page }, queryParamsHandling: 'merge' });
  }
}
