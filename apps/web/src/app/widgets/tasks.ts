import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { dayDiff, dueLabel } from '../core/format';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

@Component({
  selector: 'mw-tasks',
  imports: [Tile, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Tareas" [note]="open() + (open() === 1 ? ' pendiente' : ' pendientes')">
      @if (rows().length) {
        <ul class="-mx-2 min-h-0 flex-1 overflow-auto">
          @for (t of rows(); track t.id) {
            <li>
              <button
                role="checkbox"
                class="enabled:hover:bg-sunken rounded-plot flex min-h-13 w-full items-start gap-3 px-2 py-2 text-left"
                [attr.aria-checked]="t.done"
                [disabled]="!farm.canComplete()"
                (click)="farm.setTask(t.task, t.done ? 'pending' : 'done')"
              >
                <span
                  class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[5px] border-[1.5px]"
                  [class]="t.done ? 'bg-primary border-primary text-on-primary' : 'border-ink-2'"
                >
                  @if (t.done) {
                    <mw-icon name="check" [size]="14" />
                  }
                </span>
                <span class="min-w-0 flex-1 leading-snug">
                  <span class="block font-medium" [class]="t.done ? 'text-ink-2 line-through' : ''">{{
                    t.task.title
                  }}</span>
                  <span class="text-ink-2 text-sm">{{ t.place }}</span>
                </span>
                <span
                  class="text-sm whitespace-nowrap"
                  [class]="t.late ? 'text-danger font-semibold' : 'text-ink-2'"
                >
                  {{ t.late ? 'Atrasada, ' + t.due.toLowerCase() : t.due }}
                </span>
              </button>
            </li>
          }
        </ul>
      } @else {
        <mw-state title="Sin tareas" text="Esta parcela no tiene tareas." />
      }
    </mw-tile>
  `,
})
export class TasksWidget {
  protected readonly farm = inject(Farm);
  protected readonly rows = computed(() =>
    this.farm
      .tasks()
      .map((task) => ({
        id: task.id,
        task,
        done: task.status === 'done',
        due: dueLabel(task.dueAt),
        late: task.status !== 'done' && !!task.dueAt && dayDiff(task.dueAt) < 0,
        place: this.farm.plots().find((p) => p.id === task.plotId)?.name ?? 'Toda la finca',
      }))
      .sort((a, b) => Number(a.done) - Number(b.done)),
  );
  protected readonly open = computed(() => this.rows().filter((t) => !t.done).length);
}
