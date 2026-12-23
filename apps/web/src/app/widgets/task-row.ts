import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { TaskView } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, dueLabel } from '../core/format';
import { Editors } from '../pages/editors';
import { Icon } from '../ui/icon';

/** Una tarea: la casilla la termina y el texto abre su ficha. */
@Component({
  selector: 'mw-task-row',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-start' },
  template: `
    <button
      role="checkbox"
      class="group grid min-h-13 w-10 shrink-0 place-items-start justify-center pt-3 disabled:opacity-60"
      [attr.aria-checked]="done()"
      [attr.aria-label]="task().title"
      [disabled]="!farm.canComplete()"
      (click)="editors.toggle(task())"
    >
      <span
        class="group-enabled:group-hover:border-primary grid size-5 place-items-center rounded-[5px] border-[1.5px]"
        [class]="done() ? 'bg-primary border-primary text-on-primary' : 'border-ink-2'"
      >
        @if (done()) {
          <mw-icon name="check" [size]="14" />
        }
      </span>
    </button>
    <button
      class="hover:bg-sunken rounded-plot flex min-h-13 min-w-0 flex-1 items-start gap-3 px-2 py-2.5 text-left leading-snug"
      (click)="editors.openTask(task())"
    >
      <span class="min-w-0 flex-1">
        <span class="block font-medium" [class]="done() ? 'text-ink-2 line-through' : ''">{{
          task().title
        }}</span>
        <span class="text-ink-2 text-sm">
          @if (late()) {
            <span class="text-danger font-medium">{{ due() }}.</span>
          }
          {{ detail() }}</span
        >
      </span>
      <!-- Lo atrasado va debajo, con el detalle, para no quitarle sitio al título. -->
      @if (!late()) {
        <span class="text-ink-2 mt-px text-right text-sm whitespace-nowrap">{{ due() }}</span>
      }
    </button>
  `,
})
export class TaskRow {
  readonly task = input.required<TaskView>();
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  protected readonly done = computed(() => this.task().status === 'done');
  protected readonly late = computed(() => {
    const { dueAt } = this.task();
    return !this.done() && !!dueAt && dayDiff(dueAt) < 0;
  });
  protected readonly due = computed(() => dueLabel(this.task().dueAt));
  protected readonly detail = computed(() => {
    const t = this.task();
    return [
      t.plotName ?? 'Toda la empresa',
      t.assignee,
      t.status === 'in_progress' && 'en curso',
      t.priority === 'high' && t.status !== 'done' && 'prioridad alta',
    ]
      .filter(Boolean)
      .join(', ');
  });
}
