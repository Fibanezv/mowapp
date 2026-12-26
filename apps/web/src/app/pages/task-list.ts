import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import type { Page, TaskView } from '@mowapp/shared';
import { live } from '../core/records';
import { Pager } from '../ui/pager';
import { State } from '../ui/state';
import { TaskRow } from '../widgets/task-row';

const PER_PAGE = 20;

/** Tareas de una finca o de una parcela, pendientes o hechas. */
@Component({
  selector: 'mw-task-list',
  imports: [Pager, State, TaskRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <label class="border-line flex min-h-13 items-center gap-2 border-b px-5 font-medium"
      ><input
        type="checkbox"
        class="accent-primary size-5"
        [checked]="done()"
        (change)="done.set(!done())"
      />Ver las hechas</label
    >
    @if (list.status() === 'error') {
      <mw-state
        class="p-5"
        kind="error"
        title="No se han podido cargar las tareas"
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!data()) {
      <mw-state class="p-5" kind="loading" />
    } @else {
      <ul class="px-3 py-1" aria-label="Tareas" [attr.aria-busy]="list.isLoading()">
        @for (t of data()!.items; track t.id) {
          <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
        } @empty {
          <li class="p-2">
            <mw-state [title]="done() ? 'Todavía no hay tareas hechas' : 'No hay tareas pendientes'" />
          </li>
        }
      </ul>
      @if (data()!.total) {
        <mw-pager
          [page]="data()!.page"
          [pageSize]="data()!.pageSize"
          [total]="data()!.total"
          (go)="page.set($event)"
        />
      }
    }
  `,
})
export class TaskList {
  /** Finca o parcela. */
  readonly filters = input.required<Record<string, string>>();
  protected readonly done = signal(false);
  protected readonly page = linkedSignal({
    source: () => [this.filters(), this.done()],
    computation: () => 1,
  });
  protected readonly list = live<Page<TaskView>>(() => ({
    url: '/api/v1/tasks',
    params: {
      ...this.filters(),
      state: this.done() ? 'done' : 'open',
      page: this.page(),
      pageSize: PER_PAGE,
    },
  }));
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<TaskView> | null, Page<TaskView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
}
