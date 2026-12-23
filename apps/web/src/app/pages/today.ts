import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ACTIVITY_LABELS, type ActivityKind, type ActivityView, type Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, dayName, todayIso } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Icon, type IconName } from '../ui/icon';
import { State } from '../ui/state';
import { TaskRow } from '../widgets/task-row';
import { amount, summary } from './activity-text';
import { Editors } from './editors';

/** Lo del día para quien está en el campo: anotar rápido y ver sus tareas. */
@Component({
  selector: 'mw-today',
  imports: [Icon, RouterLink, State, TaskRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-3xl' },
  template: `
    <h1 class="title text-2xl">Hoy</h1>
    <p class="text-ink-2 mb-5">{{ date }}</p>
    @if (session.can('activities.register')) {
      <section class="mb-6" aria-labelledby="anotar">
        <h2 id="anotar" class="title mb-2">Anotar</h2>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-5">
          @for (k of kinds; track k.kind) {
            <button
              class="panel hover:bg-sunken flex min-h-14 items-center gap-3 px-4 font-medium last:max-sm:col-span-2 sm:flex-col sm:justify-center sm:gap-1.5 sm:py-3"
              (click)="editors.activity(undefined, { kind: k.kind })"
            >
              <mw-icon class="text-primary" [name]="k.icon" [size]="22" />{{ labels[k.kind] }}
            </button>
          }
        </div>
      </section>
    }
    @if (farm.data()) {
      <section class="mb-6" aria-labelledby="mis-tareas">
        <h2 id="mis-tareas" class="title mb-2">Mis tareas</h2>
        <ul class="panel px-2 py-1">
          @for (t of due(); track t.id) {
            <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
          } @empty {
            <li class="p-3">
              <mw-state
                title="Nada pendiente para hoy"
                [text]="next().length ? 'Lo siguiente está abajo.' : ''"
              />
            </li>
          }
        </ul>
      </section>
      @if (next().length) {
        <section class="mb-6" aria-labelledby="proximas">
          <h2 id="proximas" class="title mb-2">Próximos días</h2>
          <ul class="panel px-2 py-1">
            @for (t of next(); track t.id) {
              <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
            }
          </ul>
        </section>
      }
      @if (free().length) {
        <section class="mb-6" aria-labelledby="libres">
          <h2 id="libres" class="title mb-2">Sin asignar</h2>
          <ul class="panel px-2 py-1">
            @for (t of free(); track t.id) {
              <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
            }
          </ul>
        </section>
      }
      @if (logged().length) {
        <section class="mb-6" aria-labelledby="hecho">
          <h2 id="hecho" class="title mb-2">Anotado hoy</h2>
          <ul class="panel">
            @for (a of logged(); track a.id) {
              <li class="border-line border-b last:border-0">
                <button
                  class="enabled:hover:bg-sunken flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left leading-snug"
                  [disabled]="!a.editable"
                  (click)="editors.activity(a)"
                >
                  <span class="min-w-0 flex-1"
                    ><span class="block font-medium">{{ labels[a.kind] }}, {{ a.plotName }}</span
                    ><span class="text-ink-2 text-sm">{{
                      a.notes || a.inputs.length ? summary(a) : ''
                    }}</span></span
                  >
                  <span class="text-sm whitespace-nowrap tabular-nums">{{ amount(a) }}</span>
                </button>
              </li>
            }
          </ul>
        </section>
      }
      <a
        class="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
        routerLink="/agenda"
        >Ver la agenda completa</a
      >
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se han podido cargar las tareas"
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class TodayPage {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly labels = ACTIVITY_LABELS;
  protected readonly amount = amount;
  protected readonly summary = summary;
  protected readonly date = dayName(todayIso());
  protected readonly kinds: { kind: ActivityKind; icon: IconName }[] = [
    { kind: 'labor', icon: 'work' },
    { kind: 'riego', icon: 'water' },
    { kind: 'insumo', icon: 'sack' },
    { kind: 'cosecha', icon: 'harvest' },
    { kind: 'incidencia', icon: 'alert' },
  ];
  private readonly all = computed(() => this.farm.data()?.tasks ?? []);
  private readonly mine = computed(() => {
    const me = this.session.view()?.user.id;
    return this.all().filter((t) => t.assigneeId === me);
  });
  private readonly isNow = (t: { dueAt: string | null }) => !t.dueAt || dayDiff(t.dueAt) <= 0;
  protected readonly due = computed(() => this.mine().filter(this.isNow));
  protected readonly next = computed(() =>
    this.mine().filter((t) => !this.isNow(t) && dayDiff(t.dueAt!) <= 7 && t.status !== 'done'),
  );
  protected readonly free = computed(() =>
    this.all().filter((t) => !t.assigneeId && this.isNow(t) && t.status !== 'done'),
  );
  private readonly activities = live<Page<ActivityView>>(() => {
    const today = todayIso();
    return { url: '/api/v1/activities', params: { from: today, to: today, pageSize: 100 } };
  });
  protected readonly logged = computed(() => {
    const me = this.session.view()?.user.name;
    return this.activities.hasValue() ? this.activities.value().items.filter((a) => a.author === me) : [];
  });
}
