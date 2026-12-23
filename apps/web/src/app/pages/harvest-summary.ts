import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import type { HarvestTotal } from '@mowapp/shared';
import { num, todayIso } from '../core/format';
import { live } from '../core/records';
import { lastYear, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { HARVEST_TABS, Tabs } from '../ui/tabs';
import { FiguresPanel } from '../widgets/figures';
import { PlacePicker } from '../widgets/place';
import { Editors } from './editors';

/** Lo recogido por meses, por parcela y por cultivo. */
@Component({
  selector: 'mw-harvest-summary',
  imports: [FiguresPanel, Icon, PlacePicker, State, Tabs],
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
    <mw-figures show="harvest" [place]="place()" [from]="from() ?? ''" [to]="to() ?? ''">
      <mw-place [farmId]="farmId() ?? ''" [plotId]="plotId() ?? ''" (changed)="filter($event)" />
    </mw-figures>
    <h2 class="title mt-6 mb-3 text-lg">Por cultivo</h2>
    @if (totals.hasValue()) {
      <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totales por cultivo">
        @for (t of totals.value(); track $index) {
          <li class="panel p-5">
            <h3 class="title">{{ t.crop ?? 'Sin cultivo indicado' }}</h3>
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
        } @empty {
          <li class="text-ink-2">No hay cosechas en estas fechas.</li>
        }
      </ul>
    } @else if (totals.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los cultivos"
        action="Reintentar"
        (act)="totals.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class HarvestSummaryPage {
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly router = inject(Router);
  protected readonly tabs = HARVEST_TABS;
  protected readonly num = num;
  protected readonly place = computed(() => {
    const [farmId, plotId] = [this.farmId(), this.plotId()];
    return { ...(farmId && { farmId }), ...(plotId && { plotId }) };
  });
  protected readonly totals = live<HarvestTotal[]>(() => ({
    url: '/api/v1/activities/harvests',
    params: { ...(readPeriod(this.from(), this.to()) ?? lastYear(todayIso())), ...this.place() },
  }));

  protected filter({ farmId, plotId }: { farmId: string; plotId: string }) {
    const queryParams = { farmId: farmId || null, plotId: plotId || null };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }
}
