import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type MemberView, ROLE_HELP, ROLE_LABELS, ROLES, type TeamFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, num, todayIso } from '../core/format';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { TEAM_TABS, Tabs } from '../ui/tabs';
import { ROLE_OPTIONS } from './member-dialog';
import { TeamActions } from './team-actions';
import { PageTitle } from '../shell/page-title';

/** Cada persona con su función, su acceso y lo que ha hecho. Aquí se cambia la función y se da de baja. */
@Component({
  selector: 'mw-team',
  imports: [Icon, Initials, PageTitle, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Equipo</h1>
      <button class="btn btn-primary" (click)="actions.add()"><mw-icon name="plus" />Añadir persona</button>
    </header>
    <mw-tabs label="Equipo" [tabs]="tabs" />
    <section aria-label="Personas">
      @if (members.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido cargar el equipo"
          action="Reintentar"
          (act)="members.reload()"
        />
      } @else if (!members.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else {
        <ul class="grid gap-4 xl:grid-cols-2">
          @for (r of rows(); track r.member.id) {
            <li class="panel flex min-w-0 flex-col p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <mw-initials
                  class="size-11 rounded-full"
                  [class.opacity-65]="!r.member.active"
                  [name]="r.member.name"
                />
                <div class="min-w-0 flex-1">
                  <h2 class="title min-w-0 text-lg">
                    <a
                      class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                      [routerLink]="['/equipo', r.member.id]"
                      ><span class="min-w-0 break-words"
                        >{{ r.member.name }}{{ r.member.self ? ' (tú)' : '' }}</span
                      ><mw-icon class="shrink-0" name="right" [size]="18"
                    /></a>
                  </h2>
                  <p class="text-ink-2 text-sm break-all">{{ r.member.email }}</p>
                  @if (!r.member.active) {
                    <p class="text-sm font-medium">De baja, sin acceso</p>
                  } @else if (r.member.pending) {
                    <p class="text-sm">Todavía usa la contraseña temporal</p>
                  }
                </div>
              </div>
              <dl class="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                @for (f of r.facts; track f.label) {
                  <div>
                    <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                    <dd class="font-medium tabular-nums">{{ f.text }}</dd>
                  </div>
                }
              </dl>
              @if (!r.member.self) {
                <div class="mt-auto flex flex-wrap gap-2">
                  <select
                    class="field w-40! max-sm:w-full!"
                    [attr.aria-label]="'Función de ' + r.member.name"
                    [disabled]="!r.member.active || actions.busy()"
                    (change)="actions.changeRole(r.member, $event)"
                  >
                    @for (o of roles; track o.value) {
                      <option [value]="o.value" [selected]="o.value === r.member.role">{{ o.label }}</option>
                    }
                  </select>
                  @if (r.member.active) {
                    <button
                      class="btn btn-quiet"
                      [disabled]="actions.busy()"
                      (click)="actions.reset(r.member)"
                    >
                      Nueva contraseña
                    </button>
                    <button
                      class="btn btn-danger"
                      [disabled]="actions.busy()"
                      (click)="actions.deactivate(r.member)"
                    >
                      Dar de baja
                    </button>
                  } @else {
                    <button
                      class="btn btn-quiet"
                      [disabled]="actions.busy()"
                      (click)="actions.reactivate(r.member)"
                    >
                      Reactivar
                    </button>
                  }
                </div>
              }
            </li>
          }
          @if (members.value().length === 1) {
            <li class="panel p-5 xl:col-span-2">
              <mw-state title="Solo estás tú" text="Añade a las personas que trabajan en la finca.">
                <mw-scene name="team" />
              </mw-state>
            </li>
          }
        </ul>
        <p class="text-ink-2 mt-3 text-sm">
          {{
            year.failed()
              ? 'No se ha podido cargar el trabajo de los últimos 12 meses.'
              : 'Horas, labores y tareas hechas de los últimos 12 meses.'
          }}
        </p>
      }
    </section>
    <section class="mt-6" aria-labelledby="funciones">
      <h2 id="funciones" class="title mb-3 text-lg">Qué puede hacer cada función</h2>
      <dl class="panel grid gap-x-10 gap-y-4 p-5 md:grid-cols-2">
        @for (r of all; track r) {
          <div>
            <dt class="font-medium">{{ labels[r] }}</dt>
            <dd class="text-ink-2 text-sm">{{ help[r] }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
})
export class TeamPage {
  protected readonly actions = inject(TeamActions);
  private readonly farm = inject(Farm);
  protected readonly tabs = TEAM_TABS;
  protected readonly roles = ROLE_OPTIONS;
  protected readonly all = ROLES;
  protected readonly labels = ROLE_LABELS;
  protected readonly help = ROLE_HELP;
  protected readonly members = live<MemberView[]>(() => '/api/v1/team');
  protected readonly year = ranged<TeamFigure[]>('/api/v1/team/figures', () => lastYear(todayIso()));
  protected readonly rows = computed(() => this.members.value()!.map((m) => this.row(m)));

  private row(member: MemberView) {
    const work = this.year.shown()?.data.filter((f) => f.userId === member.userId);
    const sum = (key: 'minutes' | 'activities' | 'tasks') =>
      work ? work.reduce((s, f) => s + f[key], 0) : null;
    const write = (n: number | null) => (n === null ? (this.year.failed() ? '–' : '…') : num(n, 0));
    const open = (this.farm.data()?.tasks ?? []).filter(
      (t) => t.assigneeId === member.userId && t.status !== 'done',
    );
    const late = open.filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
    const minutes = sum('minutes');
    return {
      member,
      facts: [
        ...(member.self ? [{ label: 'Función', text: ROLE_LABELS[member.role] }] : []),
        { label: 'Tareas pendientes', text: this.farm.tasksText(open.length, late) },
        ...(member.self ? [] : [{ label: 'Tareas hechas', text: write(sum('tasks')) }]),
        { label: 'Labores', text: write(sum('activities')) },
        { label: 'Horas', text: write(minutes && minutes / 60) },
      ],
    };
  }
}
