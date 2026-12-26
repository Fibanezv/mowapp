import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ACTIVITY_LABELS, type ActivityKind, type ActivityView, type Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, dayName, todayIso } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Icon, type IconName } from '../ui/icon';
import { State } from '../ui/state';
import { TaskRow } from './task-row';
import { amount, summary } from '../pages/activity-text';
import { Editors } from '../pages/editors';

/** Tareas de cada bloque que se ven sin pedirlas todas. */
const TOP = 5;

/** Lo del día de quien ha entrado: anotar rápido, sus tareas y lo que ya ha anotado. */
@Component({
  selector: 'mw-today',
  imports: [Icon, State, TaskRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel block min-w-0', role: 'region', 'aria-labelledby': 'hoy' },
  template: `
    <header class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
      <div>
        <h2 id="hoy" class="title text-lg">Hoy</h2>
        <p class="text-ink-2 text-sm">{{ date }}</p>
      </div>
      @if (session.can('activities.register')) {
        <div class="flex flex-wrap gap-2 max-sm:w-full" role="group" aria-label="Anotar">
          <span class="text-ink-2 self-center text-sm max-sm:w-full sm:mr-1" aria-hidden="true">Anotar</span>
          @for (k of kinds; track k.kind) {
            <button
              class="btn btn-quiet gap-1.5 max-sm:grow max-sm:px-2!"
              (click)="editors.activity(undefined, { kind: k.kind })"
            >
              <mw-icon class="text-primary" [name]="k.icon" [size]="20" />{{ labels[k.kind] }}
            </button>
          }
        </div>
      }
    </header>
    @if (farm.data()) {
      <!-- Cada columna lleva su línea arriba y a la izquierda; las de fuera quedan recortadas. -->
      <div class="grid overflow-hidden" [class]="columns()">
        @for (g of groups(); track g.id) {
          <section
            class="border-line -ml-px min-w-0 border-t border-l px-2 pt-3 pb-2"
            [attr.aria-labelledby]="g.id"
          >
            <h3 [id]="g.id" class="title px-2">
              {{ g.title }}
              @if (g.tasks.length) {
                <span class="text-ink-2 ml-1 text-sm font-normal tabular-nums">{{ g.tasks.length }}</span>
              }
            </h3>
            <ul>
              @for (t of g.shown; track t.id) {
                <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
              } @empty {
                <li class="text-ink-2 px-2 py-2">Nada pendiente para hoy.</li>
              }
            </ul>
            @if (g.more) {
              <button
                class="min-h-11 px-2 text-sm font-medium underline-offset-4 hover:underline"
                (click)="open(g.id)"
              >
                Ver {{ g.more }} más
              </button>
            }
          </section>
        }
        @if (logged().length) {
          <section
            class="border-line -ml-px min-w-0 border-t border-l px-2 pt-3 pb-2"
            aria-labelledby="hecho"
          >
            <h3 id="hecho" class="title px-2">
              Anotado hoy
              <span class="text-ink-2 ml-1 text-sm font-normal tabular-nums">{{ logged().length }}</span>
            </h3>
            <ul>
              @for (a of logged(); track a.id) {
                <li class="border-line border-b last:border-0">
                  <button
                    class="enabled:hover:bg-sunken rounded-plot flex min-h-13 w-full items-start gap-3 px-2 py-2.5 text-left leading-snug"
                    [disabled]="!a.editable"
                    (click)="editors.activity(a)"
                  >
                    <span class="min-w-0 flex-1"
                      ><span class="block font-medium">{{ labels[a.kind] }}, {{ a.plotName }}</span
                      ><span class="text-ink-2 text-sm">{{
                        a.notes || a.inputs.length ? summary(a) : ''
                      }}</span></span
                    >
                    <span class="mt-px text-sm whitespace-nowrap tabular-nums">{{ amount(a) }}</span>
                  </button>
                </li>
              }
            </ul>
          </section>
        }
      </div>
    } @else {
      <div class="border-line border-t p-4">
        @if (farm.board.status() === 'error') {
          <mw-state
            kind="error"
            title="No se han podido cargar tus tareas"
            action="Reintentar"
            (act)="farm.board.reload()"
          />
        } @else {
          <mw-state kind="loading" />
        }
      </div>
    }
  `,
})
export class Today {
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
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  private readonly all = computed(() => this.farm.data()?.tasks ?? []);
  private readonly mine = computed(() => {
    const me = this.session.view()?.user.id;
    return this.all().filter((t) => t.assigneeId === me);
  });
  private readonly isNow = (t: { dueAt: string | null }) => !t.dueAt || dayDiff(t.dueAt) <= 0;
  private readonly due = computed(() => this.mine().filter(this.isNow));
  private readonly next = computed(() =>
    this.mine().filter((t) => !this.isNow(t) && dayDiff(t.dueAt!) <= 7 && t.status !== 'done'),
  );
  private readonly free = computed(() =>
    this.all().filter((t) => !t.assigneeId && this.isNow(t) && t.status !== 'done'),
  );
  /** Las mías salen siempre; el resto, solo si hay algo. */
  protected readonly groups = computed(() =>
    [
      { id: 'mis-tareas', title: 'Mis tareas', tasks: this.due() },
      ...[
        { id: 'proximas', title: 'Próximos días', tasks: this.next() },
        { id: 'libres', title: 'Sin asignar', tasks: this.free() },
      ].filter((g) => g.tasks.length),
    ].map((g) => {
      // Si solo sobra una, se muestra.
      const all = this.opened().has(g.id) || g.tasks.length <= TOP + 1;
      return { ...g, shown: all ? g.tasks : g.tasks.slice(0, TOP), more: all ? 0 : g.tasks.length - TOP };
    }),
  );
  /** Tantas columnas como bloques haya. */
  protected readonly columns = computed(() => {
    const count = this.groups().length + (this.logged().length ? 1 : 0);
    return ['', '', 'md:grid-cols-2', 'md:grid-cols-2 xl:grid-cols-3', 'md:grid-cols-2 xl:grid-cols-4'][
      count
    ];
  });
  private readonly activities = live<Page<ActivityView>>(() => {
    const today = todayIso();
    return { url: '/api/v1/activities', params: { from: today, to: today, pageSize: 100 } };
  });
  protected readonly logged = computed(() => {
    const me = this.session.view()?.user.name;
    return this.activities.hasValue() ? this.activities.value().items.filter((a) => a.author === me) : [];
  });

  protected open(id: string) {
    this.opened.update((now) => new Set(now).add(id));
  }
}
