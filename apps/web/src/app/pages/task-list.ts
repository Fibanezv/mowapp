import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import type { Page, TaskView } from '@mowapp/shared';
import { num } from '../core/format';
import { live } from '../core/records';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { TaskRow } from '../widgets/task-row';

const PER_PAGE = 20;

/** Tareas de una finca o de una parcela, pendientes o hechas. */
@Component({
  selector: 'mw-task-list',
  imports: [Icon, State, TaskRow],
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
      @if (pages() > 1) {
        <nav
          class="border-line flex flex-wrap items-center justify-between gap-3 border-t p-4"
          aria-label="Páginas"
        >
          <p class="text-ink-2">Página {{ page() }} de {{ pages() }}, {{ num(data()!.total) }} tareas</p>
          <div class="flex gap-2">
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página anterior"
              [disabled]="page() <= 1"
              (click)="page.set(page() - 1)"
            >
              <mw-icon name="left" />
            </button>
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página siguiente"
              [disabled]="page() >= pages()"
              (click)="page.set(page() + 1)"
            >
              <mw-icon name="right" />
            </button>
          </div>
        </nav>
      }
    }
  `,
})
export class TaskList {
  /** Finca o parcela. */
  readonly filters = input.required<Record<string, string>>();
  protected readonly num = num;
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
  protected readonly pages = computed(() => Math.ceil((this.data()?.total ?? 0) / PER_PAGE));
}
