import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';
import { TaskRow } from './task-row';

@Component({
  selector: 'mw-tasks',
  imports: [Tile, TaskRow, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile
      title="Tareas"
      link="/agenda"
      [query]="query()"
      [note]="open() + (open() === 1 ? ' pendiente' : ' pendientes')"
    >
      @if (rows().length) {
        <ul class="-mx-2 min-h-0 flex-1 overflow-auto">
          @for (t of rows(); track t.id) {
            <li><mw-task-row [task]="t" /></li>
          }
        </ul>
      } @else {
        <mw-state title="Sin tareas pendientes" />
      }
    </mw-tile>
  `,
})
export class TasksWidget {
  protected readonly farm = inject(Farm);
  protected readonly query = computed(() => ({ vista: 'lista', ...this.farm.place() }));
  protected readonly rows = computed(() =>
    [...this.farm.tasks()].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')),
  );
  protected readonly open = computed(() => this.rows().filter((t) => t.status !== 'done').length);
}
