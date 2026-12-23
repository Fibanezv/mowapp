import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import type { ActivityView, CampaignView, HarvestTotal, Page } from '@mowapp/shared';
import { longDate, num, todayIso } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { type Column, DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Tabs, WORK_TABS } from '../ui/tabs';
import { PlacePicker } from '../widgets/place';
import { Editors } from './editors';

/** Lo recogido en cada campaña, por cultivo y parcela. */
@Component({
  selector: 'mw-harvests',
  imports: [DataTable, Icon, PlacePicker, Scene, State, Tabs],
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
    <mw-tabs label="Labores" [tabs]="tabs" />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-72 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Periodo</span>
        <select class="field" (change)="choose($event)">
          <option value="">Todo</option>
          @for (c of dated(); track c.id) {
            <option [value]="c.id" [selected]="c.id === campaignId()">{{ c.name }}</option>
          }
        </select>
      </label>
      <mw-place [farmId]="place().farmId" [plotId]="place().plotId" (changed)="place.set($event)" />
    </div>
    @if (totals.hasValue() && totals.value().length) {
      <ul class="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totales por cultivo">
        @for (t of totals.value(); track $index) {
          <li class="panel p-5">
            <h2 class="title">{{ t.crop ?? 'Sin cultivo indicado' }}</h2>
            <p class="figure mt-1 text-2xl">{{ num(t.quantity) }} {{ t.unit }}</p>
            <p class="text-ink-2 mt-0.5 text-sm">
              En {{ t.harvests === 1 ? '1 cosecha' : t.harvests + ' cosechas' }}
            </p>
            <dl class="mt-3 text-sm">
              @for (p of t.plots; track p.name) {
                <div class="border-line flex justify-between gap-3 border-t py-1.5">
                  <dt>{{ p.name }}</dt>
                  <dd class="whitespace-nowrap tabular-nums">{{ num(p.quantity) }} {{ t.unit }}</dd>
                </div>
              }
            </dl>
          </li>
        }
      </ul>
    } @else if (totals.isLoading() && !totals.hasValue()) {
      <mw-state class="mb-4" kind="loading" />
    }
    @if (first()) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay cosechas"
        text="Cuando anotes la primera verás aquí lo recogido por cultivo y parcela."
      >
        <mw-scene name="harvest" />
      </mw-state>
    } @else {
      <mw-table
        class="panel"
        caption="Cosechas anotadas"
        [columns]="columns"
        [page]="data()"
        sort="-date"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="canEdit"
        (edit)="editors.activity($event)"
        (go)="page.set($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class HarvestsPage {
  protected readonly editors = inject(Editors);
  protected readonly session = inject(Session);
  protected readonly tabs = WORK_TABS;
  protected readonly num = num;
  protected readonly canEdit = (a: ActivityView) => a.editable;
  private readonly campaigns = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly dated = computed(() =>
    this.campaigns.hasValue() ? this.campaigns.value().filter((c) => c.startDate) : [],
  );
  /** Empieza en la campaña en la que estamos. */
  protected readonly campaignId = linkedSignal(() => {
    const today = todayIso();
    return this.dated().find((c) => c.startDate! <= today && (c.endDate ?? '9') >= today)?.id ?? '';
  });
  private readonly period = computed(() => {
    const c = this.dated().find((x) => x.id === this.campaignId());
    return c ? { from: c.startDate!, ...(c.endDate && { to: c.endDate }) } : {};
  });
  protected readonly place = signal({ farmId: '', plotId: '' });
  private readonly filters = computed(() => {
    const { farmId, plotId } = this.place();
    return { ...this.period(), ...(farmId && { farmId }), ...(plotId && { plotId }) };
  });
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  private readonly ready = computed(() => this.campaigns.hasValue() || this.campaigns.status() === 'error');

  protected readonly totals = live<HarvestTotal[]>(() =>
    this.ready() ? { url: '/api/v1/activities/harvests', params: this.filters() } : undefined,
  );
  protected readonly list = live<Page<ActivityView>>(() =>
    this.ready()
      ? { url: '/api/v1/activities', params: { ...this.filters(), kind: 'cosecha', page: this.page() } }
      : undefined,
  );
  protected readonly data = linkedSignal<Page<ActivityView> | null, Page<ActivityView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  /** No hay ninguna cosecha en ningún periodo. */
  protected readonly first = computed(
    () =>
      this.list.hasValue() &&
      !this.list.value().total &&
      !this.campaignId() &&
      !this.place().farmId &&
      !this.place().plotId,
  );
  protected readonly columns: Column<ActivityView>[] = [
    { label: 'Cultivo', text: (a) => a.crop ?? 'Cosecha' },
    { label: 'Parcela', text: (a) => a.plotName },
    { label: 'Fecha', text: (a) => longDate(a.date) },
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

  protected choose(event: Event) {
    this.campaignId.set((event.target as HTMLSelectElement).value);
  }
}
