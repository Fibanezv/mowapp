import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router, RouterLink } from '@angular/router';
import { Farm } from '../core/farm';
import type { Period } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { PlacePicker } from '../widgets/place';
import { ActivityList } from './activity-list';
import { Editors } from './editors';
import type { PlacePageId } from './place-tabs';
import { Result } from './result';
import { TaskList } from './task-list';

/** Barra de una pestaña: qué se puede añadir y dónde está la lista de toda la empresa. */
interface Bar {
  note?: string;
  add?: string;
  run?: () => unknown;
  more: string;
  link: string;
  query: Params;
}

/** Tareas, labores, cosechas o resultado de una finca, de una parcela, de un cultivo o de una campaña, dentro de su ficha. */
@Component({
  selector: 'mw-place-lists',
  imports: [ActivityList, Icon, PlacePicker, Result, RouterLink, State, TaskList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (bar(); as b) {
      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        @if (farmId() || open()) {
          <mw-place
            bare
            [fixed]="!open()"
            [farmId]="farmId()"
            [plotId]="plotId()"
            (changed)="choose($event)"
          />
        }
        <a
          class="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
          [routerLink]="b.link"
          [queryParams]="b.query"
          >{{ b.more }}</a
        >
        @if (b.add) {
          <button class="btn btn-primary ml-auto max-sm:w-full" (click)="b.run!()">
            <mw-icon name="plus" />{{ b.add }}
          </button>
        }
      </div>
    }
    @switch (ver()) {
      @case ('tareas') {
        <mw-task-list class="panel" [filters]="place()" />
      }
      @case ('labores') {
        <mw-activity-list class="panel" [filters]="place()" />
      }
      @case ('cosechas') {
        <mw-activity-list class="panel" harvests [filters]="place()" />
      }
      @case ('resultado') {
        @if (farm.seesResult()) {
          <mw-result
            [plots]="!!farmId() || open()"
            [dates]="dates()"
            [cropId]="cropId()"
            [farmId]="farmId()"
            [plotId]="plotId()"
            [from]="from()"
            [to]="to()"
          />
        } @else {
          <mw-state class="panel p-5" title="Tu puesto no permite ver las ventas ni los costes" />
        }
      }
    }
    @if (bar()?.note; as note) {
      <p class="text-ink-2 mt-3 text-sm">{{ note }}</p>
    }
  `,
})
export class PlaceLists {
  /** Cultivo de la ficha, si es de un cultivo. */
  readonly cropId = input('');
  /** Fechas de la ficha, si es de una campaña. */
  readonly dates = input<Period | null>(null);
  /** Finca de la ficha o, en la de un cultivo o una campaña, la elegida. */
  readonly farmId = input('');
  /** Parcela de la ficha o la elegida. */
  readonly plotId = input('');
  readonly ver = input<PlacePageId>();
  readonly from = input('');
  readonly to = input('');
  protected readonly farm = inject(Farm);
  private readonly editors = inject(Editors);
  private readonly router = inject(Router);
  private readonly session = inject(Session);

  /** La ficha no es de un sitio: se puede elegir cualquiera. */
  protected readonly open = computed(() => !!this.cropId() || !!this.dates());
  protected readonly place = computed((): Record<string, string> => ({
    ...this.dates(),
    ...(this.cropId() && { cropId: this.cropId() }),
    ...(this.plotId() ? { plotId: this.plotId() } : this.farmId() && { farmId: this.farmId() }),
  }));
  /** Parcela con la que se abren los formularios, si no hay duda de cuál es. */
  private readonly only = computed(() => {
    const plots = this.farm.sites().find((s) => s.id === this.farmId())?.plots ?? [];
    return this.plotId() || (plots.length === 1 ? plots[0]!.id : '');
  });
  protected readonly bar = computed((): Bar | null => {
    const query = this.place();
    const plotId = this.only();
    const register = this.session.can('activities.register');
    switch (this.ver()) {
      case 'tareas':
        return {
          ...(this.session.can('tasks.manage') && {
            add: 'Nueva tarea',
            run: () => this.editors.task(undefined, { plotId }),
          }),
          note: 'Las tareas sin parcela son de toda la empresa y están en la agenda.',
          more: 'Ver en la agenda',
          link: '/agenda',
          query: { vista: 'lista', ...query },
        };
      case 'labores':
        return {
          ...(register && {
            add: 'Anotar labor',
            run: () => this.editors.activity(undefined, { plotId }),
          }),
          more: 'Buscar por texto, tipo o fecha',
          link: '/campo/labores/detalle',
          query,
        };
      case 'cosechas':
        return {
          ...(register && {
            add: 'Anotar cosecha',
            run: () => this.editors.activity(undefined, { kind: 'cosecha', plotId }),
          }),
          more: 'Buscar por texto o fecha',
          link: '/campo/cosechas/detalle',
          query,
        };
      default:
        return null;
    }
  });

  protected choose({ farmId, plotId }: { farmId: string; plotId: string }) {
    const queryParams = { ...(this.open() && { farmId: farmId || null }), plotId: plotId || null };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }
}
