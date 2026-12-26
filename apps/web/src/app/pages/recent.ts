import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ActivityView, Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { longDate } from '../core/format';
import { type Place, within } from '../core/place';
import { live } from '../core/records';
import { Tile } from '../ui/tile';
import { TaskRow } from '../widgets/task-row';
import { amount, summary } from './activity-text';

const ROWS = 5;

/** Próximas tareas y últimas labores de una finca o de una parcela. */
@Component({
  selector: 'mw-recent',
  imports: [TaskRow, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-4 lg:grid-cols-2' },
  template: `
    <mw-tile title="Próximas tareas" [link]="base() + '/tareas'">
      <ul class="-mx-2">
        @for (t of pending(); track t.id) {
          <li class="border-line border-t"><mw-task-row [task]="t" /></li>
        } @empty {
          <li class="text-ink-2 px-2">No hay tareas pendientes.</li>
        }
      </ul>
    </mw-tile>
    <mw-tile title="Últimas labores" [link]="base() + '/labores'">
      <ol>
        @for (a of latest(); track a.id) {
          <li
            class="border-line grid min-h-13 grid-cols-[1fr_auto] items-center gap-x-4 border-t py-2 leading-snug"
          >
            <span class="min-w-0"
              ><span class="block font-medium">{{ summary(a) }}</span
              ><span class="text-ink-2 text-sm"
                >{{ place().plotId ? '' : a.plotName + ', ' }}{{ longDate(a.date) }}</span
              ></span
            >
            <span class="text-sm tabular-nums">{{ amount(a) }}</span>
          </li>
        } @empty {
          @if (activities.hasValue()) {
            <li class="text-ink-2">Sin labores anotadas.</li>
          } @else if (activities.status() === 'error') {
            <li class="text-ink-2">No se han podido cargar.</li>
          }
        }
      </ol>
    </mw-tile>
  `,
})
export class Recent {
  readonly place = input.required<Place>();
  /** Dirección de la ficha. */
  readonly base = input.required<string>();
  private readonly farm = inject(Farm);
  protected readonly amount = amount;
  protected readonly summary = summary;
  protected readonly longDate = longDate;
  protected readonly pending = computed(() =>
    within(this.farm.data()?.tasks ?? [], this.place())
      .filter((t) => t.status !== 'done')
      .slice(0, ROWS),
  );
  protected readonly activities = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: { ...this.place(), pageSize: ROWS },
  }));
  protected readonly latest = computed(() =>
    this.activities.hasValue() ? this.activities.value().items : [],
  );
}
