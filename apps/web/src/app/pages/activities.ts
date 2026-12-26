import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type ActivityView, type Page } from '@mowapp/shared';
import { everything } from '../core/sheet';
import { chosen, Filters } from '../ui/filters';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { DateRange } from '../ui/date-range';
import { DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Tabs, WORK_TABS } from '../ui/tabs';
import { CropPicker } from '../widgets/crop';
import { PlacePicker } from '../widgets/place';
import { activityColumns } from './activity-list';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

/** Los filtros viven en la dirección: se pueden compartir y el botón Atrás funciona. */
@Component({
  selector: 'mw-activities',
  imports: [Filters, CropPicker, DataTable, DateRange, Icon, PageTitle, PlacePicker, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Labores</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity()">
          <mw-icon name="plus" />Anotar labor
        </button>
      }
    </header>
    <mw-tabs label="Labores" [tabs]="tabs" />
    <mw-filters class="mb-4" [count]="chosen(kind(), farmId(), plotId(), cropId(), from() || to())">
      <label search class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Nota, material, parcela o cultivo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <mw-place [farmId]="farmId() ?? ''" [plotId]="plotId() ?? ''" (changed)="filter({ ...$event })" />
      <mw-crop [cropId]="cropId() ?? ''" (changed)="filter({ cropId: $event })" />
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
      <div class="flex flex-wrap gap-1" role="group" aria-label="Tipo de labor">
        @for (k of kinds; track k.id) {
          <button
            class="rounded-plot min-h-11 px-3 font-medium"
            [class]="(kind() ?? '') === k.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
            [attr.aria-pressed]="(kind() ?? '') === k.id"
            (click)="filter({ kind: k.id })"
          >
            {{ k.label }}
          </button>
        }
      </div>
    </mw-filters>
    @if (first()) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay labores"
        text="Cuando anotes una aparecerá aquí, con su parcela y su fecha."
      >
        <mw-scene name="work" />
      </mw-state>
    } @else {
      <mw-table
        [file]="'Labores'"
        [every]="every"
        class="panel"
        caption="Labores registradas"
        [columns]="columns()"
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
export class ActivitiesPage {
  protected readonly chosen = chosen;
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly tabs = WORK_TABS;
  protected readonly canEdit = (a: ActivityView) => a.editable;
  private readonly router = inject(Router);
  readonly q = input<string>();
  readonly kind = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly cropId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  protected readonly kinds = [
    { id: '', label: 'Todas' },
    ...ACTIVITY_KINDS.map((id) => ({ id: id as string, label: ACTIVITY_LABELS[id] })),
  ];
  protected readonly columns = computed(() => activityColumns(this.session.can('costs.manage')));

  private readonly params = computed(() => {
    const params: Record<string, string> = {};
    for (const key of ['q', 'kind', 'farmId', 'plotId', 'cropId', 'from', 'to', 'sort', 'page'] as const) {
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

  /** No hay ninguna labor, ni siquiera sin filtros. */
  protected readonly first = computed(
    () =>
      this.list.hasValue() &&
      !this.list.value().total &&
      !this.q() &&
      !this.kind() &&
      !this.farmId() &&
      !this.plotId() &&
      !this.cropId(),
  );

  private timer?: ReturnType<typeof setTimeout>;
  protected search(e: Event) {
    const q = this.value(e).trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected value(e: Event) {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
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
