import { booleanAttribute, ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { type MetricCard, MetricCards } from '../ui/metric-cards';
import { State } from '../ui/state';
import { PeriodPicker } from './period';

/** Título y datos a la izquierda, filtros a la derecha y debajo las tarjetas. El filtro va en la dirección. */
@Component({
  selector: 'mw-metric-block',
  imports: [MetricCards, PeriodPicker, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'region', '[attr.aria-label]': 'title()' },
  template: `
    <header class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-2">
      <div class="min-w-0">
        <h2 class="title text-lg">{{ title() }}</h2>
        <p class="text-ink-2 text-sm">{{ info() }}</p>
      </div>
      <div class="flex flex-wrap items-end gap-2 max-sm:w-full sm:justify-end">
        @if (options().length > 1) {
          <label class="min-w-0 max-sm:w-full sm:w-56"
            ><span class="sr-only">{{ label() }}</span>
            <select class="field" (change)="choose($event)">
              <option value="">{{ all() }}</option>
              @for (o of options(); track o.id) {
                <option [value]="o.id" [selected]="o.id === chosen()">{{ o.name }}</option>
              }
            </select>
          </label>
        }
        <mw-period
          bare
          label="Fechas"
          [from]="from()"
          [to]="to()"
          [failed]="failed() && ready()"
          (retry)="retry.emit()"
        />
      </div>
    </header>
    @if (ready()) {
      <mw-metric-cards [cards]="cards()" />
    } @else if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        action="Reintentar"
        (act)="retry.emit()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class MetricBlock {
  readonly title = input.required<string>();
  readonly info = input('');
  readonly cards = input.required<MetricCard[]>();
  readonly ready = input(false, { transform: booleanAttribute });
  readonly failed = input(false);
  readonly from = input('');
  readonly to = input('');
  /** Entre quiénes se puede elegir; con uno o ninguno no sale. */
  readonly options = input<{ id: string; name: string }[]>([]);
  readonly chosen = input('');
  readonly label = input('');
  readonly all = input('');
  /** Nombre del filtro en la dirección. */
  readonly param = input('');
  readonly retry = output();
  private readonly router = inject(Router);

  protected choose(event: Event) {
    const queryParams = { [this.param()]: (event.target as HTMLSelectElement).value || null };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
