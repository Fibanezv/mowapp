import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type ActivityView, type Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, longDate, num } from '../core/format';
import { type Column, DataTable } from '../ui/data-table';

/** Los filtros viven en la dirección: se pueden compartir y el botón Atrás funciona. */
@Component({
  selector: 'mw-activities',
  imports: [DataTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="wide mb-4 text-3xl md:text-4xl">Labores</h1>
    <div class="mb-1.5 flex flex-wrap items-end gap-3">
      <label class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Nota, parcela o cultivo"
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
      <div class="flex flex-wrap gap-1" role="group" aria-label="Tipo de labor">
        @for (k of kinds; track k.id) {
          <button
            class="rounded-plot min-h-11 px-3 font-semibold"
            [class]="(kind() ?? '') === k.id ? 'bg-primary text-on-primary' : 'bg-surface hover:bg-sunken'"
            [attr.aria-pressed]="(kind() ?? '') === k.id"
            (click)="filter({ kind: k.id })"
          >
            {{ k.label }}
          </button>
        }
      </div>
    </div>
    <mw-table
      class="bg-surface rounded-plot"
      caption="Labores registradas"
      [columns]="columns"
      [page]="data()"
      [sort]="sort() ?? '-date'"
      [busy]="list.isLoading()"
      [failed]="list.status() === 'error'"
      (sortChange)="filter({ sort: $event })"
      (go)="go($event)"
      (retry)="list.reload()"
    />
  `,
})
export class ActivitiesPage {
  protected readonly farm = inject(Farm);
  private readonly router = inject(Router);
  readonly q = input<string>();
  readonly kind = input<string>();
  readonly plotId = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  protected readonly kinds = [
    { id: '', label: 'Todas' },
    ...ACTIVITY_KINDS.map((id) => ({ id: id as string, label: ACTIVITY_LABELS[id] })),
  ];
  protected readonly columns: Column<ActivityView>[] = [
    { label: 'Labor', text: (a) => a.notes ?? ACTIVITY_LABELS[a.kind] },
    { label: 'Tipo', text: (a) => ACTIVITY_LABELS[a.kind] },
    { label: 'Parcela', sort: 'plot', text: (a) => a.plotName, crop: (a) => a.crop },
    { label: 'Fecha', sort: 'date', text: (a) => longDate(a.date) },
    { label: 'Tiempo', sort: 'minutes', numeric: true, text: (a) => (a.minutes ? duration(a.minutes) : '–') },
    {
      label: 'Cantidad',
      numeric: true,
      text: (a) =>
        a.liters ? `${num(a.liters / 1000)} m³` : a.quantity ? `${num(a.quantity)} ${a.unit ?? ''}` : '–',
    },
  ];

  protected readonly list = httpResource<Page<ActivityView>>(() => {
    const params: Record<string, string> = {};
    for (const key of ['q', 'kind', 'plotId', 'sort', 'page'] as const) {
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
