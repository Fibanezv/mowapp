import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { ACTIVITY_LABELS, type ActivityView, type Page } from '@mowapp/shared';
import { everything } from '../core/sheet';
import { duration, longDate, money, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { type Column, DataTable } from '../ui/data-table';
import { measure, summary } from './activity-text';
import { Editors } from './editors';

/** Mano de obra y productos. Un guion si no hay nada que valorar. */
const cost = ({ cost: c }: ActivityView) =>
  c && c.labourCents + c.inputsCents ? money(c.labourCents + c.inputsCents) : '–';

export const activityColumns = (withCost: boolean): Column<ActivityView>[] => [
  { label: 'Labor', text: summary },
  { label: 'Tipo', text: (a) => ACTIVITY_LABELS[a.kind] },
  { label: 'Parcela', sort: 'plot', text: (a) => a.plotName },
  { label: 'Cultivo', text: (a) => a.crop ?? '–' },
  { label: 'Fecha', sort: 'date', text: (a) => longDate(a.date) },
  {
    label: 'Tiempo',
    raw: (a) => (a.minutes ? +((a.minutes * (a.people ?? 1)) / 60).toFixed(2) : null),
    sort: 'minutes',
    numeric: true,
    text: (a) => (a.minutes ? duration(a.minutes * (a.people ?? 1)) : '–'),
  },
  {
    label: 'Cantidad',
    main: true,
    numeric: true,
    text: (a) => measure(a) || '–',
  },
  ...(withCost
    ? [
        {
          label: 'Coste',
          numeric: true,
          text: cost,
          raw: (a: ActivityView) => (a.cost ? (a.cost.labourCents + a.cost.inputsCents) / 100 : null),
        },
      ]
    : []),
];
export const HARVEST_COLUMNS: Column<ActivityView>[] = [
  { label: 'Cultivo', text: (a) => a.crop ?? 'Cosecha' },
  { label: 'Parcela', sort: 'plot', text: (a) => a.plotName },
  { label: 'Fecha', sort: 'date', text: (a) => longDate(a.date) },
  { label: 'Calidad', text: (a) => a.quality ?? '–' },
  { label: 'Destino', text: (a) => a.destination ?? '–' },
  {
    label: 'Cantidad',
    main: true,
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

/** Labores o cosechas de una finca o de una parcela. Al abrir una labor se corrige; una cosecha lleva a su ficha. */
@Component({
  selector: 'mw-activity-list',
  imports: [DataTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <mw-table
      [file]="harvests() ? 'Cosechas' : 'Labores'"
      [every]="every"
      [caption]="harvests() ? 'Cosechas' : 'Labores'"
      [columns]="columns()"
      [page]="data()"
      [sort]="sort()"
      [busy]="list.isLoading()"
      [failed]="list.status() === 'error'"
      [editable]="canOpen()"
      [openLabel]="harvests() ? 'Ver la ficha' : 'Editar'"
      [empty]="harvests() ? 'Sin cosechas anotadas' : 'Sin labores anotadas'"
      (edit)="open($event)"
      (sortChange)="order($event)"
      (go)="page.set($event)"
      (retry)="list.reload()"
    />
  `,
})
export class ActivityList {
  /** Los que admite la API: finca, parcela, tipo y fechas. */
  readonly filters = input.required<Record<string, string>>();
  readonly harvests = input(false, { transform: booleanAttribute });
  private readonly editors = inject(Editors);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  /** Una cosecha tiene su ficha; una labor solo se corrige. */
  protected readonly canOpen = computed(() => (a: ActivityView) => this.harvests() || a.editable);
  protected readonly sort = signal('-date');
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly columns = computed(() =>
    this.harvests() ? HARVEST_COLUMNS : activityColumns(this.session.can('costs.manage')),
  );
  protected readonly list = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: {
      ...this.filters(),
      ...(this.harvests() && { kind: 'cosecha' }),
      sort: this.sort(),
      page: this.page(),
    },
  }));
  private readonly records = inject(Records);
  protected readonly every = () =>
    everything<ActivityView>(this.records, '/activities', {
      ...this.filters(),
      ...(this.harvests() && { kind: 'cosecha' }),
      sort: this.sort(),
    });
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<ActivityView> | null, Page<ActivityView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  protected open(a: ActivityView) {
    if (this.harvests()) void this.router.navigate(['/campo/cosechas', a.id]);
    else void this.editors.activity(a);
  }
  protected order(sort: string) {
    this.sort.set(sort);
    this.page.set(1);
  }
}
