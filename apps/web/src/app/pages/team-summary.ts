import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type MemberView, ROLE_LABELS } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, num } from '../core/format';
import { live } from '../core/records';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { TEAM_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { TeamMetrics } from '../widgets/team-metrics';
import { type Check, Checks } from './checks';
import { TeamActions } from './team-actions';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

const late = (n: number) => `${num(n)} ${n === 1 ? 'tarea atrasada' : 'tareas atrasadas'}`;

/** El equipo de un vistazo: quién es quién, el trabajo de cada persona y lo que tiene pendiente. */
@Component({
  selector: 'mw-team-summary',
  imports: [Amounts, Checks, Icon, Listing, PageTitle, RouterLink, Scene, State, Tabs, TeamMetrics, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Equipo</h1>
      <button class="btn btn-primary" (click)="actions.add()"><mw-icon name="plus" />Añadir persona</button>
    </header>
    <mw-tabs label="Equipo" [tabs]="tabs" />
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
      @if (members.value().length === 1) {
        <mw-state
          class="panel mb-6 p-5"
          title="Solo estás tú"
          text="Añade a las personas que trabajan en la finca."
        >
          <mw-scene name="team" />
        </mw-state>
      }
      <mw-team-metrics
        class="mb-4"
        [people]="signers()"
        [userId]="persona() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid items-start gap-4" [class.lg:grid-cols-[1.7fr_1fr]]="checks().length">
        <mw-tile title="Tareas pendientes" note="Por persona">
          @if (loads().length) {
            <mw-amounts [items]="loads()" />
          } @else {
            <p class="text-ink-2">No hay tareas pendientes.</p>
          }
          <a
            class="mt-3 inline-flex min-h-11 items-center self-start font-medium underline underline-offset-4"
            routerLink="/agenda"
            [queryParams]="{ vista: 'lista' }"
            >Ver la agenda</a
          >
        </mw-tile>
        <mw-checks [checks]="checks()" />
      </div>
      <mw-listing title="Listado de personas" label="Personas" [items]="cards()" />
    }
  `,
})
export class TeamSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly persona = input<string>();
  protected readonly actions = inject(TeamActions);
  private readonly farm = inject(Farm);
  protected readonly tabs = TEAM_TABS;
  protected readonly members = live<MemberView[]>(() => '/api/v1/team');
  protected readonly signers = computed(() =>
    this.members.value()!.map((m) => ({ id: m.userId, name: m.name })),
  );
  private readonly tasks = computed(() => (this.farm.data()?.tasks ?? []).filter((t) => t.status !== 'done'));
  /** Quien tiene acceso; las bajas están en el detalle. */
  protected readonly people = computed(() =>
    this.members
      .value()!
      .filter((m) => m.active)
      .map((member) => {
        const own = this.tasks().filter((t) => t.assigneeId === member.userId);
        const behind = own.filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
        return {
          member,
          open: own.length,
          late: behind,
          text: behind
            ? late(behind)
            : own.length
              ? `${num(own.length)} ${own.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}`
              : 'Sin tareas pendientes',
        };
      }),
  );
  protected readonly cards = computed(() =>
    this.people().map(({ member: m, late, text }): ListItem => ({
      id: m.id,
      name: m.self ? `${m.name} (tú)` : m.name,
      link: ['/equipo', m.id],
      detail: ROLE_LABELS[m.role],
      more: text,
      warn: late > 0,
      art: {},
    })),
  );
  protected readonly loads = computed(() => {
    const free = this.tasks().filter((t) => !t.assigneeId).length;
    return [
      ...this.people().map((p) => ({
        name: p.member.name,
        value: p.open,
        text: num(p.open),
        detail: p.late ? `${num(p.late)} ${p.late === 1 ? 'atrasada' : 'atrasadas'}` : '',
      })),
      { name: 'Sin asignar', value: free, text: num(free), detail: '' },
    ]
      .filter((r) => r.value)
      .sort((a, b) => b.value - a.value);
  });
  protected readonly checks = computed((): Check[] => {
    const free = this.tasks().filter((t) => !t.assigneeId && t.dueAt && dayDiff(t.dueAt) < 0).length;
    return [
      ...this.people()
        .filter((p) => p.late)
        .map((p) => ({
          id: `tareas-${p.member.id}`,
          name: p.member.name,
          text: late(p.late),
          link: ['/equipo', p.member.id, 'tareas'],
          warn: true,
        })),
      ...(free
        ? [
            {
              id: 'libres',
              name: 'Sin asignar',
              text: late(free),
              link: '/agenda',
              query: { vista: 'lista' },
              warn: true,
            },
          ]
        : []),
      ...this.people()
        .filter((p) => p.member.pending)
        .map((p) => ({
          id: `clave-${p.member.id}`,
          name: p.member.name,
          text: 'Todavía usa la contraseña temporal',
          link: ['/equipo', p.member.id],
          warn: false,
        })),
    ];
  });
}
