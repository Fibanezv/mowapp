import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { isLow } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, eur } from '../core/format';
import { readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { HoursWidget, IrrigationWidget, SalesWidget } from '../widgets/charts';
import { FarmPlans } from '../widgets/farm-plans';
import { LotsWidget } from '../widgets/lots';
import { PeriodPicker } from '../widgets/period';
import { PlacePicker } from '../widgets/place';
import { StockWidget } from '../widgets/stock';
import { TasksWidget } from '../widgets/tasks';
import { WeatherWidget } from '../widgets/weather';

interface Fact {
  label: string;
  value: string;
  warn: boolean;
  note?: string;
  /** No depende de la finca ni de la parcela. */
  shared?: boolean;
  link: string;
  query?: Params;
}

@Component({
  selector: 'mw-dashboard',
  imports: [
    PeriodPicker,
    RouterLink,
    Icon,
    State,
    FarmPlans,
    PlacePicker,
    TasksWidget,
    WeatherWidget,
    StockWidget,
    LotsWidget,
    HoursWidget,
    IrrigationWidget,
    SalesWidget,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div class="min-w-0">
        <nav class="text-ink-2 flex min-h-6 flex-wrap items-center gap-x-1 text-sm" aria-label="Dónde estás">
          @for (c of trail(); track c.label) {
            <button
              class="hover:text-ink -my-2 min-h-10 font-medium underline-offset-4 hover:underline"
              (click)="c.go()"
            >
              {{ c.label }}</button><mw-icon name="right" [size]="14" />
          } @empty {
            {{ session.view()?.organization?.name }}
          }
        </nav>
        <h1 class="title text-2xl">{{ heading() }}</h1>
      </div>
      @if (farm.plots().length) {
        <div class="flex gap-3 max-sm:w-full">
          <mw-place [farmId]="farm.farmId()" [plotId]="farm.plotId() ?? ''" (changed)="choose($event)" />
        </div>
      }
    </header>
    @if (farm.data()) {
      <dl
        class="panel mb-4 grid grid-cols-2"
        [class]="facts().length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'"
      >
        @for (f of facts(); track f.label) {
          <div
            class="border-line px-5 py-4 max-lg:last:odd:col-span-2 max-lg:nth-[n+3]:border-t max-lg:even:border-l lg:not-first:border-l"
          >
            <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
            <dd class="figure mt-0.5 text-2xl" [class]="f.warn ? 'text-danger' : ''">
              <a
                class="-my-2 inline-block py-2 underline-offset-4 hover:underline"
                [routerLink]="f.link"
                [queryParams]="f.query"
                >{{ f.value }}</a
              >
            </dd>
            @if (f.note) {
              <dd class="text-danger text-sm font-medium">{{ f.note }}</dd>
            }
            @if (f.shared && farm.scoped()) {
              <dd class="text-ink-2 text-sm">Toda la empresa</dd>
            }
          </div>
        }
      </dl>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <mw-farm-plans class="min-h-72 md:col-span-2 md:min-h-[calc(30rem+2px)]" />
        <mw-tasks class="block md:max-xl:col-span-2 xl:h-[calc(30rem+2px)]" />
        <mw-weather />
        <mw-stock />
        <mw-lots class="md:max-xl:col-span-2" />
        <mw-period
          class="mt-2 md:col-span-2 xl:col-span-3"
          label="Horas, riego y ventas"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
          [failed]="farm.periodFailed()"
          (retry)="farm.retryPeriod()"
        />
        <mw-hours />
        <mw-irrigation [class.xl:col-span-2]="!farm.data()?.orders" />
        @if (farm.data()?.orders) {
          <mw-sales class="md:max-xl:col-span-2" />
        }
      </div>
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se ha podido cargar el panel"
        text="El servidor no responde o faltan los datos de ejemplo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class DashboardPage {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  /** Fechas de las horas, el riego y las ventas. */
  readonly from = input<string>();
  readonly to = input<string>();

  constructor() {
    effect(() => this.farm.period.set(readPeriod(this.from(), this.to())));
    // La ficha de cada parcela enseña siempre los últimos doce meses.
    inject(DestroyRef).onDestroy(() => this.farm.period.set(null));
  }

  protected readonly heading = computed(() => {
    const { plot, site, many, sites } = this.farm;
    if (plot()) return plot()!.name;
    if (site()) return site()!.name;
    if (many()) return 'Todas las fincas';
    const only = sites()[0];
    return only && only.id !== 'none' ? only.name : this.session.view()?.organization.name;
  });
  /** Los niveles por encima del que se está viendo. */
  protected readonly trail = computed(() => {
    const levels: { label: string; go: () => void }[] = [];
    const plot = this.farm.plot();
    if (this.farm.many() && this.farm.scoped())
      levels.push({ label: 'Todas las fincas', go: () => this.farm.chooseFarm('') });
    if (plot) {
      const site = this.farm.plotSite();
      if (this.farm.many() && site)
        levels.push({ label: site.name, go: () => this.farm.chooseFarm(site.id) });
      else levels.push({ label: 'Todas las parcelas', go: () => this.farm.plotId.set(null) });
    }
    return levels;
  });
  protected choose({ farmId, plotId }: { farmId: string; plotId: string }) {
    if (farmId !== this.farm.farmId()) this.farm.chooseFarm(farmId);
    this.farm.plotId.set(plotId || null);
  }

  protected readonly facts = computed<Fact[]>(() => {
    const d = this.farm.data();
    if (!d) return [];
    const plot = this.farm.plot();
    const late = this.farm
      .tasks()
      .filter((t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0).length;
    const low = d.stock.filter(isLow).length;
    const owed = d.owed;
    const plots = plot ? [plot] : this.farm.visible().flatMap((s) => s.plots);
    const area = plots.reduce((s, p) => s + (p.areaHa ?? 0), 0);
    return [
      {
        label: plot
          ? 'Superficie'
          : `Superficie en ${plots.length === 1 ? '1 parcela' : `${plots.length} parcelas`}`,
        value: this.farm.area(area),
        warn: false,
        link: '/campo',
      },
      {
        label: 'Tareas atrasadas',
        value: String(late),
        warn: late > 0,
        link: '/agenda',
        query: { vista: 'lista', ...this.farm.place() },
      },
      {
        label: 'Productos bajo mínimo',
        value: String(low),
        warn: low > 0,
        shared: true,
        link: '/almacen',
        query: low ? { mostrar: 'low' } : {},
      },
      ...(owed
        ? [
            {
              label: 'Pendiente de cobro',
              shared: true,
              value: eur(owed.pendingCents),
              warn: false,
              note: owed.overdueCents ? `${eur(owed.overdueCents)} vencidos` : '',
              link: '/ventas',
              query: { payment: 'pending' },
            },
          ]
        : []),
    ];
  });
}
