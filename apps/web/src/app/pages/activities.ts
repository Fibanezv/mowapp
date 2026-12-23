import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type ActivityView, type Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, longDate, money } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { DateRange } from '../ui/date-range';
import { type Column, DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Tabs, WORK_TABS } from '../ui/tabs';
import { measure, summary } from './activity-text';
import { Editors } from './editors';

/** Mano de obra y productos. Un guion si no hay nada que valorar. */
const cost = ({ cost: c }: ActivityView) =>
  c && c.labourCents + c.inputsCents ? money(c.labourCents + c.inputsCents) : '–';

/** Los filtros viven en la dirección: se pueden compartir y el botón Atrás funciona. */
@Component({
  selector: 'mw-activities',
  imports: [DataTable, DateRange, Icon, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Labores</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity()">
          <mw-icon name="plus" />Anotar labor
        </button>
      }
    </header>
    <mw-tabs label="Labores" [tabs]="tabs" />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Nota, producto, parcela o cultivo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <label class="basis-52"
        ><span class="mb-1 block text-sm font-semibold">Parcela</span>
        <select class="field" (change)="filter({ plotId: value($event) })">
          <option value="">Todas</option>
          @for (p of farm.plots(); track p.id) {
            <option [value]="p.id" [selected]="p.id === plotId()">{{ p.name }}</option>
          }
        </select>
      </label>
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
    </div>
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
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly tabs = WORK_TABS;
  protected readonly canEdit = (a: ActivityView) => a.editable;
  private readonly router = inject(Router);
  readonly q = input<string>();
  readonly kind = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  protected readonly kinds = [
    { id: '', label: 'Todas' },
    ...ACTIVITY_KINDS.map((id) => ({ id: id as string, label: ACTIVITY_LABELS[id] })),
  ];
  protected readonly columns = computed<Column<ActivityView>[]>(() => [
    { label: 'Labor', text: summary },
    { label: 'Tipo', text: (a) => ACTIVITY_LABELS[a.kind] },
    { label: 'Parcela', sort: 'plot', text: (a) => a.plotName },
    { label: 'Cultivo', text: (a) => a.crop ?? '–' },
    { label: 'Fecha', sort: 'date', text: (a) => longDate(a.date) },
    {
      label: 'Tiempo',
      sort: 'minutes',
      numeric: true,
      text: (a) => (a.minutes ? duration(a.minutes * (a.people ?? 1)) : '–'),
    },
    {
      label: 'Cantidad',
      numeric: true,
      text: (a) => measure(a) || '–',
    },
    ...(this.session.can('costs.manage') ? [{ label: 'Coste', numeric: true, text: cost }] : []),
  ]);

  protected readonly list = live<Page<ActivityView>>(() => {
    const params: Record<string, string> = {};
    for (const key of ['q', 'kind', 'plotId', 'from', 'to', 'sort', 'page'] as const) {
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

  /** No hay ninguna labor, ni siquiera sin filtros. */
  protected readonly first = computed(
    () => this.list.hasValue() && !this.list.value().total && !this.q() && !this.kind() && !this.plotId(),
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
