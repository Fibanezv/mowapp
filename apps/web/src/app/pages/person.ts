import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type ActivityView, type MemberView, type Page, ROLE_HELP, ROLE_LABELS } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, longDate } from '../core/format';
import { live } from '../core/records';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { TaskRow } from '../widgets/task-row';
import { TeamMetrics } from '../widgets/team-metrics';
import { ActivityList } from './activity-list';
import { amount, summary } from './activity-text';
import { ROLE_OPTIONS } from './member-dialog';
import { PERSON_PAGES } from './place-tabs';
import { TaskList } from './task-list';
import { TeamActions } from './team-actions';

const ROWS = 5;

/** Ficha de una persona: su función y su acceso, el trabajo que anota y sus tareas. */
@Component({
  selector: 'mw-person',
  imports: [ActivityList, Icon, Initials, RouterLink, State, Tabs, TaskList, TaskRow, TeamMetrics, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium" routerLink="/equipo"
      ><mw-icon name="left" [size]="18" />Equipo</a
    >
    @if (person(); as p) {
      <section [attr.aria-label]="'Ficha de ' + p.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-initials class="size-12 rounded-full text-lg" [name]="p.name" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ p.name }}</h1>
              <p class="text-ink-2">{{ labels[p.role] }}{{ p.active ? '' : ', de baja' }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (p.self) {
              <a class="btn btn-quiet" routerLink="/cuenta">Mi cuenta</a>
            } @else if (p.active) {
              <button class="btn btn-quiet" [disabled]="actions.busy()" (click)="actions.reset(p)">
                Nueva contraseña
              </button>
              <button class="btn btn-danger" [disabled]="actions.busy()" (click)="actions.deactivate(p)">
                Dar de baja
              </button>
            } @else {
              <button class="btn btn-primary" [disabled]="actions.busy()" (click)="actions.reactivate(p)">
                Reactivar
              </button>
            }
          </div>
        </header>
        <mw-tabs label="Ficha de la persona" [tabs]="tabs()" />
        @switch (ver()) {
          @case ('tareas') {
            <section class="panel" aria-label="Tareas"><mw-task-list [filters]="tasks()" /></section>
          }
          @case ('labores') {
            <section class="panel" aria-label="Labores">
              <mw-activity-list [filters]="activities()" />
            </section>
          }
          @default {
            <section class="panel mb-6 grid gap-x-10 gap-y-4 p-5 lg:grid-cols-2" aria-label="Datos">
              <dl class="text-sm">
                @for (f of facts(); track f[0]) {
                  <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                    <dt class="text-ink-2 shrink-0">{{ f[0] }}</dt>
                    <dd class="min-w-0 text-right font-medium break-words" [class.text-danger]="f[2]">
                      {{ f[1] }}
                    </dd>
                  </div>
                }
              </dl>
              <div>
                @if (p.self) {
                  <p class="font-medium">{{ labels[p.role] }}</p>
                } @else {
                  <label class="block max-w-xs"
                    ><span class="mb-1 block text-sm font-semibold">Función</span>
                    <select
                      class="field"
                      [disabled]="!p.active || actions.busy()"
                      (change)="actions.changeRole(p, $event)"
                    >
                      @for (o of roles; track o.value) {
                        <option [value]="o.value" [selected]="o.value === p.role">{{ o.label }}</option>
                      }
                    </select>
                  </label>
                }
                <p class="text-ink-2 mt-2 text-sm">{{ help[p.role] }}</p>
              </div>
            </section>
            <mw-team-metrics
              class="mb-4"
              fixed
              [people]="[]"
              [userId]="p.userId"
              [base]="base()"
              [from]="from() ?? ''"
              [to]="to() ?? ''"
            />
            <div class="grid items-start gap-4 lg:grid-cols-2">
              <mw-tile title="Próximas tareas" [link]="base() + '/tareas'">
                <ul class="-mx-2">
                  @for (t of pending().slice(0, rows); track t.id) {
                    <li class="border-line border-t"><mw-task-row [task]="t" /></li>
                  } @empty {
                    <li class="text-ink-2 px-2">No tiene tareas pendientes.</li>
                  }
                </ul>
              </mw-tile>
              <mw-tile title="Últimas labores anotadas" [link]="base() + '/labores'">
                <ol>
                  @for (a of latest(); track a.id) {
                    <li
                      class="border-line grid min-h-13 grid-cols-[1fr_auto] items-center gap-x-4 border-t py-2 leading-snug"
                    >
                      <span class="min-w-0"
                        ><span class="block font-medium">{{ summary(a) }}</span
                        ><span class="text-ink-2 text-sm"
                          >{{ a.plotName }}, {{ longDate(a.date) }}</span
                        ></span
                      ><span class="text-sm tabular-nums">{{ amount(a) }}</span>
                    </li>
                  } @empty {
                    <li class="text-ink-2">
                      {{ last.status() === 'error' ? 'No se han podido cargar.' : 'Sin labores anotadas.' }}
                    </li>
                  }
                </ol>
              </mw-tile>
            </div>
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Persona del equipo</h1>
      @if (members.status() === 'error' || members.hasValue()) {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir esta ficha"
          action="Reintentar"
          (act)="members.reload()"
        />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class PersonPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<(typeof PERSON_PAGES)[number]['id']>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly actions = inject(TeamActions);
  private readonly farm = inject(Farm);
  protected readonly labels = ROLE_LABELS;
  protected readonly help = ROLE_HELP;
  protected readonly roles = ROLE_OPTIONS;
  protected readonly rows = ROWS;
  protected readonly summary = summary;
  protected readonly amount = amount;
  protected readonly longDate = longDate;
  protected readonly members = live<MemberView[]>(() => '/api/v1/team');
  protected readonly person = computed(() =>
    this.members.hasValue() ? (this.members.value().find((m) => m.id === this.id()) ?? null) : null,
  );
  protected readonly last = live<Page<ActivityView>>(() =>
    this.person() ? `/api/v1/activities?authorId=${this.person()!.userId}&pageSize=${ROWS}` : undefined,
  );
  protected readonly latest = computed(() => (this.last.hasValue() ? this.last.value().items : []));
  protected readonly base = computed(() => `/equipo/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...PERSON_PAGES.map((p) => ({ path: `${this.base()}/${p.id}`, label: p.label })),
  ]);
  protected readonly tasks = computed(() => ({ assigneeId: this.person()!.userId }));
  protected readonly activities = computed(() => ({ authorId: this.person()!.userId }));
  protected readonly pending = computed(() =>
    (this.farm.data()?.tasks ?? []).filter(
      (t) => t.assigneeId === this.person()?.userId && t.status !== 'done',
    ),
  );
  protected readonly facts = computed((): [string, string, boolean?][] => {
    const p = this.person()!;
    const late = this.pending().filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
    return [
      ['Correo', p.email],
      [
        'Acceso',
        !p.active ? 'De baja, sin acceso' : p.pending ? 'Todavía usa la contraseña temporal' : 'Activo',
      ],
      ['Tareas pendientes', this.farm.tasksText(this.pending().length, late), late > 0],
    ];
  });
}
