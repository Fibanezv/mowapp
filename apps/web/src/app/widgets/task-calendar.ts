import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Page, TaskView } from '@mowapp/shared';
import { addMonths, monthOf } from '../core/calendar';
import { Farm } from '../core/farm';
import { dayDiff, dayName, monthName, todayIso } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Editors } from '../pages/editors';
import { Icon } from '../ui/icon';
import { TaskRow } from './task-row';

/** El mes con sus tareas. Al tocar un día se ven las suyas y se puede añadir otra. */
@Component({
  selector: 'mw-task-calendar',
  imports: [Icon, RouterLink, TaskRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel flex min-w-0 flex-col' },
  template: `
    <header class="flex items-center gap-1 px-4 pt-3 pb-1">
      <h2 class="title mr-auto text-lg" aria-live="polite">{{ heading() }}</h2>
      @if (day() !== today) {
        <button class="btn btn-quiet" (click)="day.set(today)">Hoy</button>
      }
      <button class="btn btn-icon hover:bg-sunken" aria-label="Mes anterior" (click)="move(-1)">
        <mw-icon name="left" />
      </button>
      <button class="btn btn-icon hover:bg-sunken" aria-label="Mes siguiente" (click)="move(1)">
        <mw-icon name="right" />
      </button>
    </header>
    <div class="text-ink-2 grid grid-cols-7 px-3 text-center text-sm" aria-hidden="true">
      @for (d of ['L', 'M', 'X', 'J', 'V', 'S', 'D']; track d) {
        <span class="py-1">{{ d }}</span>
      }
    </div>
    <ol class="grid grid-cols-7 px-3 pb-3" [attr.aria-label]="heading()">
      @for (c of cells(); track c.day) {
        <li>
          <button
            class="rounded-plot flex h-12 w-full flex-col items-center pt-1"
            [class]="day() === c.day ? 'bg-accent text-on-accent' : 'hover:bg-sunken'"
            [attr.aria-pressed]="day() === c.day"
            [attr.aria-current]="c.day === today ? 'date' : null"
            [attr.aria-label]="c.label"
            (click)="day.set(c.day)"
          >
            <span
              class="grid size-7 place-items-center rounded-full text-sm tabular-nums"
              [class]="
                c.day === today ? 'bg-primary text-on-primary font-semibold' : c.outside ? 'text-ink-2' : ''
              "
              >{{ c.number }}</span
            >
            <span class="flex h-1.5 gap-0.5">
              @for (dot of c.dots; track $index) {
                <span
                  class="size-1.5 rounded-full"
                  [class]="
                    dot === 'done' ? 'bg-ink-2 opacity-50' : dot === 'late' ? 'bg-danger' : 'bg-primary'
                  "
                ></span>
              }
            </span>
          </button>
        </li>
      }
    </ol>
    <section class="border-line border-t px-3 pt-3 pb-2" [attr.aria-label]="'Tareas del ' + dayTitle()">
      <div class="flex min-h-11 items-center justify-between gap-2 px-2">
        <h3 class="title">{{ dayTitle() }}</h3>
        @if (session.can('tasks.manage')) {
          <button class="btn btn-primary" aria-label="Añadir tarea" (click)="add()">
            <mw-icon name="plus" [size]="18" />Añadir
          </button>
        }
      </div>
      @if (list.status() === 'error') {
        <p class="text-ink-2 px-2 py-2" role="alert">No se han podido cargar las tareas del mes.</p>
        <button class="btn btn-quiet mx-2" (click)="list.reload()">Reintentar</button>
      } @else {
        <ul>
          @for (t of ofDay(); track t.id) {
            <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
          } @empty {
            <li class="text-ink-2 px-2 py-2">{{ tasks() ? 'Sin tareas este día.' : 'Cargando…' }}</li>
          }
        </ul>
      }
    </section>
    @if (late().length) {
      <section class="border-line border-t px-3 pt-3 pb-2" aria-label="Tareas atrasadas">
        <h3 class="title text-danger px-2">Atrasadas</h3>
        <ul>
          @for (t of late().slice(0, 3); track t.id) {
            <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
          }
        </ul>
      </section>
    }
    <a
      class="border-line mt-auto flex min-h-12 items-center border-t px-5 font-medium underline-offset-4 hover:underline"
      [routerLink]="'/agenda'"
      [queryParams]="late().length > 3 || undated() ? { vista: 'lista' } : {}"
      >{{ more() }}</a
    >
  `,
})
export class TaskCalendar {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  private readonly editors = inject(Editors);
  protected readonly today = todayIso();
  protected readonly day = signal(this.today);
  protected readonly heading = computed(() => monthName(this.day()));
  protected readonly dayTitle = computed(() => dayName(this.day()));
  /** Solo cambia con el mes, para no pedir las tareas al tocar cada día. */
  private readonly month = computed(() => this.day().slice(0, 7));
  private readonly days = computed(() => monthOf(`${this.month()}-01`));

  protected readonly list = live<Page<TaskView>>(() => {
    const days = this.days();
    const params = { state: 'all', from: days[0]!, to: days.at(-1)!, pageSize: 500 };
    return { url: '/api/v1/tasks', params };
  });
  /** Siguen las del mes anterior hasta que llegan las del nuevo; `null`, todavía ninguna. */
  protected readonly tasks = linkedSignal<TaskView[] | null, TaskView[] | null>({
    source: () => (this.list.hasValue() ? this.list.value().items : null),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  protected readonly cells = computed(() =>
    this.days().map((day) => {
      const all = (this.tasks() ?? []).filter((t) => t.dueAt === day);
      const open = all.filter((t) => t.status !== 'done').length;
      return {
        day,
        number: Number(day.slice(8)),
        outside: day.slice(0, 7) !== this.month(),
        dots: all
          .map((t) => (t.status === 'done' ? 'done' : day < this.today ? 'late' : 'open'))
          .sort((a, b) => Number(a === 'done') - Number(b === 'done'))
          .slice(0, 3),
        label: `${dayName(day)}, ${open === 1 ? '1 tarea pendiente' : `${open || 'sin'} tareas pendientes`}`,
      };
    }),
  );
  protected readonly ofDay = computed(() => (this.tasks() ?? []).filter((t) => t.dueAt === this.day()));
  private readonly open = computed(() => (this.farm.data()?.tasks ?? []).filter((t) => t.status !== 'done'));
  /** Se ven desde cualquier mes. Las del día elegido ya están en su lista. */
  protected readonly late = computed(() =>
    this.open().filter((t) => t.dueAt && t.dueAt !== this.day() && dayDiff(t.dueAt) < 0),
  );
  protected readonly undated = computed(() => this.open().filter((t) => !t.dueAt).length);
  protected readonly more = computed(() => {
    const rest = [
      this.late().length > 3 && `${this.late().length - 3} atrasadas más`,
      this.undated() && `${this.undated()} sin fecha`,
    ].filter(Boolean);
    return rest.length ? `Ver la agenda (${rest.join(', ')})` : 'Ver la agenda';
  });

  /** Al cambiar de mes se elige su día 1, u hoy si es el mes actual. */
  protected move(by: number) {
    const first = addMonths(`${this.month()}-01`, by);
    this.day.set(first.slice(0, 7) === this.today.slice(0, 7) ? this.today : first);
  }
  protected add() {
    return this.editors.task(undefined, { dueAt: this.day(), plotId: '' });
  }
}
