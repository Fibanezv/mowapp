import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ActivityView, Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { longDate } from '../core/format';
import { type Place, within } from '../core/place';
import { live } from '../core/records';
import type { Period } from '../core/series';
import { Tile } from '../ui/tile';
import { TaskRow } from '../widgets/task-row';
import { amount, summary } from './activity-text';

const ROWS = 5;

/** Próximas tareas y últimas labores de una finca, de una parcela, de un cultivo o de una campaña. */
@Component({
  selector: 'mw-recent',
  imports: [TaskRow, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-4 lg:grid-cols-2' },
  template: `
    <mw-tile title="Próximas tareas" [link]="plotIds() || dates() ? '' : base() + '/tareas'">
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
  /** Las parcelas de un cultivo: una tarea es de una parcela, no de lo que lleva plantado. */
  readonly plotIds = input<string[]>();
  /** Las de una campaña. */
  readonly dates = input<Period | null>(null);
  /** Dirección de la ficha. */
  readonly base = input.required<string>();
  private readonly farm = inject(Farm);
  protected readonly amount = amount;
  protected readonly summary = summary;
  protected readonly longDate = longDate;
  protected readonly pending = computed(() =>
    (this.plotIds()
      ? (this.farm.data()?.tasks ?? []).filter((t) => t.plotId && this.plotIds()!.includes(t.plotId))
      : within(this.farm.data()?.tasks ?? [], this.place())
    )
      .filter((t) => t.status !== 'done' && this.inside(t.dueAt))
      .slice(0, ROWS),
  );
  protected readonly activities = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: { ...this.place(), ...this.dates(), pageSize: ROWS },
  }));
  protected readonly latest = computed(() =>
    this.activities.hasValue() ? this.activities.value().items : [],
  );

  private inside(date: string | null) {
    const dates = this.dates();
    return !dates || (!!date && date >= dates.from && date <= dates.to);
  }
}
