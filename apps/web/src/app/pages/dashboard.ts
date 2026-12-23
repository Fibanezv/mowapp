import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { isLow } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, eur } from '../core/format';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { HoursWidget, IrrigationWidget, SalesWidget } from '../widgets/charts';
import { FarmPlan } from '../widgets/farm-plan';
import { LotsWidget } from '../widgets/lots';
import { StockWidget } from '../widgets/stock';
import { TasksWidget } from '../widgets/tasks';
import { WeatherWidget } from '../widgets/weather';

@Component({
  selector: 'mw-dashboard',
  imports: [
    Icon,
    State,
    FarmPlan,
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
    <header class="mb-5 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <h1 class="title text-2xl">{{ session.view()?.organization?.name }}</h1>
      @if (farm.plot(); as p) {
        <button class="btn bg-accent text-on-accent" (click)="farm.plotId.set(null)">
          Solo {{ p.name }}<mw-icon name="close" [size]="16" /><span class="sr-only"
            >Quitar la selección</span
          >
        </button>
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
            <dd class="figure mt-0.5 text-2xl" [class]="f.warn ? 'text-danger' : ''">{{ f.value }}</dd>
          </div>
        }
      </dl>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section class="panel md:col-span-2" aria-label="Plano de la finca">
          <mw-farm-plan class="h-72 md:h-[30rem]" />
        </section>
        <mw-tasks class="block md:max-xl:col-span-2 xl:h-[calc(30rem+2px)]" />
        <mw-weather />
        <mw-stock />
        <mw-lots class="md:max-xl:col-span-2" />
        <mw-hours />
        <mw-irrigation [class.xl:col-span-2]="!farm.data()?.orders" />
        @if (farm.data()?.orders) {
          <mw-sales class="md:max-xl:col-span-2" />
        }
      </div>
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se ha podido cargar la finca"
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
  protected readonly facts = computed(() => {
    const d = this.farm.data();
    if (!d) return [];
    const plot = this.farm.plot();
    const late = this.farm
      .tasks()
      .filter((t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0).length;
    const low = d.stock.filter(isLow).length;
    const owed = d.orders?.reduce((s, o) => s + o.totalCents - o.paidCents, 0);
    const area = (plot ? [plot] : d.plots).reduce((s, p) => s + (p.areaHa ?? 0), 0);
    return [
      {
        label: plot ? 'Superficie' : `Superficie en ${d.plots.length} parcelas`,
        value: this.farm.area(area),
        warn: false,
      },
      { label: 'Tareas atrasadas', value: String(late), warn: late > 0 },
      { label: 'Productos bajo mínimo', value: String(low), warn: low > 0 },
      ...(owed === undefined ? [] : [{ label: 'Pendiente de cobro', value: eur(owed), warn: false }]),
    ];
  });
}
