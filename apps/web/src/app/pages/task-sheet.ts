import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, Injector, signal } from '@angular/core';
import {
  PRIORITY_LABELS,
  REPEAT_LABELS,
  TASK_LABELS,
  TASK_STATUSES,
  type TaskStatus,
  type TaskView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dueLabel, longDate } from '../core/format';
import { Session } from '../core/session';
import { Editors } from './editors';
import { Icon } from '../ui/icon';

/** Ficha de una tarea, con su estado y, para quien organiza el trabajo, la edición. */
@Component({
  selector: 'mw-task-sheet',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-surface rounded-plot block max-h-[90dvh] w-lg max-w-[calc(100vw-2rem)] overflow-auto p-6',
  },
  template: `
    <h2 id="task-title" class="title text-lg">{{ task.title }}</h2>
    <dl class="mt-3 text-sm">
      @for (f of facts; track f[0]) {
        <div class="border-line flex justify-between gap-4 border-b py-2">
          <dt class="text-ink-2">{{ f[0] }}</dt>
          <dd class="text-right font-medium">{{ f[1] }}</dd>
        </div>
      }
    </dl>
    @if (task.notes) {
      <p class="mt-3 whitespace-pre-line">{{ task.notes }}</p>
    }
    @if (farm.canComplete()) {
      <div class="bg-sunken rounded-plot mt-5 grid grid-cols-3 p-1" role="group" aria-label="Estado">
        @for (s of statuses; track s) {
          <button
            class="min-h-11 rounded-[6px] px-2 font-medium"
            [class]="status() === s ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-ink-2'"
            [attr.aria-pressed]="status() === s"
            (click)="change(s)"
          >
            {{ labels[s] }}
          </button>
        }
      </div>
    }
    <div class="mt-5 flex flex-wrap justify-end gap-2">
      @if (session.can('tasks.manage')) {
        <button class="btn btn-edit mr-auto" (click)="edit()">
          <mw-icon name="edit" [size]="18" />Editar
        </button>
      }
      <button class="btn btn-quiet" (click)="ref.close()">Cerrar</button>
      @if (session.can('activities.register') && !task.activityId && status() !== 'done') {
        <button class="btn btn-primary" (click)="finish()">Terminar y anotar labor</button>
      }
    </div>
  `,
})
export class TaskSheet {
  protected readonly task = inject<TaskView>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef>(DialogRef);
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  /** Se pide al usarlo: los formularios también abren esta ficha. */
  private readonly injector = inject(Injector);
  protected readonly status = signal(this.task.status);
  protected readonly statuses = TASK_STATUSES;
  protected readonly labels = TASK_LABELS;
  protected readonly facts = [
    ['Parcela', this.task.plotName ?? 'Toda la empresa'],
    ['Responsable', this.task.assignee ?? 'Sin asignar'],
    [
      'Fecha',
      this.task.dueAt
        ? `${longDate(this.task.dueAt)} (${dueLabel(this.task.dueAt).toLowerCase()})`
        : 'Sin fecha',
    ],
    ['Prioridad', PRIORITY_LABELS[this.task.priority]],
    ...(this.task.repeat ? [['Se repite', REPEAT_LABELS[this.task.repeat]]] : []),
    ...(this.task.activityId ? [['Labor', 'Anotada al terminarla']] : []),
  ];

  protected change(status: TaskStatus) {
    if (status === this.status()) return;
    this.status.set(status);
    void this.farm.setTask(this.task, status);
    this.ref.close();
  }
  protected edit() {
    this.ref.close();
    void this.injector.get(Editors).task(this.task);
  }
  protected finish() {
    this.ref.close();
    void this.injector.get(Editors).finishWithActivity(this.task);
  }
}
