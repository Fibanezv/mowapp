import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { type Params, Router, RouterLink } from '@angular/router';
import {
  type ActivityView,
  type FarmView,
  IRRIGATION_LABELS,
  type Page,
  type PlantingView,
  type PlotView,
} from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { longDate } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { FarmPlan } from '../widgets/farm-plan';
import { Metrics } from '../widgets/metrics';
import { PlacePicker } from '../widgets/place';
import { TaskRow } from '../widgets/task-row';
import { WeatherSource, WeatherWidget } from '../widgets/weather';
import { ActivityList } from './activity-list';
import { amount, summary } from './activity-text';
import { Editors } from './editors';
import { FARM_PAGES, type FarmPageId } from './farm-tabs';
import { PlantingList } from './planting-list';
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

/** Ficha de una finca, con todo lo suyo en pestañas. Se consulta y se corrige sin salir de ella. */
@Component({
  selector: 'mw-farm',
  imports: [
    ActivityList,
    CropTexture,
    FarmPlan,
    Icon,
    Metrics,
    PlacePicker,
    PlantingList,
    PlotPlan,
    Result,
    RouterLink,
    State,
    Tabs,
    TaskList,
    TaskRow,
    Tile,
    WeatherSource,
    WeatherWidget,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/campo/fincas"
      ><mw-icon name="left" [size]="18" />Fincas</a
    >
    @if (site(); as s) {
      <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="title text-2xl break-words">{{ farm.nameOf(s) }}</h1>
          <p class="text-ink-2">{{ subtitle() }}</p>
        </div>
        @if (view(); as v) {
          @if (canEdit()) {
            <div class="flex gap-2">
              <button class="btn btn-quiet" (click)="edit(v)">
                <mw-icon name="edit" [size]="18" />Editar finca
              </button>
              <button class="btn btn-quiet" (click)="archive(v)">Archivar</button>
            </div>
          }
        }
      </header>
      <mw-tabs label="Ficha de la finca" [tabs]="tabs()" />

      @if (!ver()) {
        <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
          <section class="panel grid min-h-72 lg:min-h-96" aria-label="Plano de la finca">
            <mw-farm-plan links [margin]="4" [site]="s" (pick)="openPlot($event)" />
          </section>
          <section class="panel flex flex-col p-5" aria-label="Datos de la finca">
            <mw-weather class="bg-sunken" [site]="s" />
            <dl class="mt-3 text-sm">
              @for (f of facts(); track f.label) {
                <div class="border-line flex justify-between gap-4 border-b py-2.5">
                  <dt class="text-ink-2">{{ f.label }}</dt>
                  <dd class="min-w-0 text-right font-medium" [class.text-danger]="f.warn">{{ f.text }}</dd>
                </div>
              }
            </dl>
            @if (crops().length) {
              <h2 class="mt-4 mb-2 text-sm font-semibold">Cultivos</h2>
              <ul class="flex flex-col gap-2 text-sm">
                @for (c of crops(); track c.name) {
                  <li class="flex items-center gap-2">
                    <mw-crop-texture class="size-5 shrink-0 rounded-[4px]" [crop]="c.crop" [scale]="3.5" />
                    <span class="min-w-0 flex-1">{{ c.name }}</span>
                    <span class="text-ink-2 tabular-nums">{{ farm.area(c.areaHa) }}</span>
                  </li>
                }
              </ul>
            }
            @if (view()?.notes; as notes) {
              <h2 class="mt-4 mb-1 text-sm font-semibold">Notas</h2>
              <p class="text-sm whitespace-pre-line">{{ notes }}</p>
            }
            <mw-weather-source class="mt-auto pt-4" />
          </section>
        </div>
        @if (s.plots.length) {
          <mw-metrics
            class="mb-4"
            fixed
            [farmId]="s.id"
            [plotId]="plotId() ?? ''"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
          />
        }
        <div class="grid items-start gap-4 lg:grid-cols-2">
          <mw-tile title="Próximas tareas" [link]="base() + '/tareas'">
            <ul class="-mx-2">
              @for (t of pending(); track t.id) {
                <li class="border-line border-t"><mw-task-row [task]="t" /></li>
              } @empty {
                <li class="text-ink-2 px-2">No hay tareas pendientes.</li>
              }
            </ul>
          </mw-tile>
          <mw-tile title="Últimas labores" [link]="base() + '/labores'">
            <ol>
              @for (a of latest(); track a.id) {
                <li
                  class="border-line grid min-h-13 grid-cols-[1fr_auto] items-center gap-x-4 border-t py-2 leading-snug"
                >
                  <span class="min-w-0"
                    ><span class="block font-medium">{{ summary(a) }}</span
                    ><span class="text-ink-2 text-sm">{{ a.plotName }}, {{ longDate(a.date) }}</span></span
                  >
                  <span class="text-sm tabular-nums">{{ amount(a) }}</span>
                </li>
              } @empty {
                @if (activities.hasValue()) {
                  <li class="text-ink-2">Sin labores anotadas.</li>
                } @else if (activities.status() === 'error') {
                  <li class="text-ink-2">No se han podido cargar.</li>
                }
              }
            </ol>
          </mw-tile>
        </div>
      }

      @if (bar(); as b) {
        <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <mw-place bare fixed [farmId]="s.id" [plotId]="plot()" (changed)="choosePlot($event.plotId)" />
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
        @case ('parcelas') {
          <section aria-label="Parcelas de la finca">
            @if (canEdit()) {
              <p class="mb-4 flex justify-end">
                <a
                  class="btn btn-primary max-sm:w-full"
                  routerLink="/campo/parcelas/nueva"
                  [queryParams]="{ finca: s.id }"
                  ><mw-icon name="plus" />Nueva parcela</a
                >
              </p>
            }
            <ul class="panel" aria-label="Parcelas">
              @for (p of s.plots; track p.id) {
                <li
                  class="border-line grid grid-cols-[4.5rem_1fr] items-center gap-x-4 gap-y-3 border-b p-4 last:border-0 sm:grid-cols-[6rem_1fr_auto] sm:px-5"
                >
                  @if (farm.shapes().get(p.id); as shape) {
                    <mw-plot-plan class="h-14 sm:h-18" [shape]="shape" [scale]="2.4" />
                  } @else {
                    <span class="text-ink-2 grid h-14 place-items-center sm:h-18"
                      ><mw-icon name="plot"
                    /></span>
                  }
                  <div class="min-w-0 leading-snug">
                    <h2>
                      <button
                        class="-my-2 min-h-11 text-left font-semibold underline-offset-4 hover:underline"
                        (click)="openPlot(p.id)"
                      >
                        {{ p.name }}
                      </button>
                    </h2>
                    <p>{{ [p.crop ?? 'Sin cultivo', p.variety].filter(yes).join(', ') }}</p>
                    <p class="text-ink-2 text-sm">{{ plotDetail(p) }}</p>
                  </div>
                  @if (canEdit()) {
                    <div class="flex gap-2 max-sm:col-span-2">
                      <a
                        class="btn btn-quiet"
                        [attr.aria-label]="'Editar ' + p.name"
                        [routerLink]="['/campo/parcelas', p.id]"
                        [queryParams]="{ finca: s.id }"
                        >Editar</a
                      >
                      <button
                        class="btn btn-quiet"
                        [attr.aria-label]="'Archivar ' + p.name"
                        (click)="archivePlot(p)"
                      >
                        Archivar
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="p-5">
                  <mw-state title="Esta finca no tiene parcelas" text="Añade la primera con su contorno." />
                </li>
              }
            </ul>
            @if (archivedPlots().length) {
              <h2 class="title mt-6 mb-3">Parcelas archivadas</h2>
              <ul class="panel" aria-label="Parcelas archivadas">
                @for (p of archivedPlots(); track p.id) {
                  <li
                    class="border-line flex min-h-14 flex-wrap items-center gap-3 border-b px-5 py-2 last:border-0"
                  >
                    <span class="flex-1 font-medium">{{ p.name }}</span>
                    @if (canEdit()) {
                      <button
                        class="btn btn-quiet"
                        [attr.aria-label]="'Recuperar ' + p.name"
                        (click)="restorePlot(p)"
                      >
                        Recuperar
                      </button>
                    }
                  </li>
                }
              </ul>
            }
          </section>
        }
        @case ('cultivos') {
          @if (plantings.status() === 'error') {
            <mw-state
              class="panel p-5"
              kind="error"
              title="No se han podido cargar los cultivos"
              action="Reintentar"
              (act)="plantings.reload()"
            />
          } @else {
            <div class="grid items-start gap-4 lg:grid-cols-2">
              @for (p of s.plots; track p.id) {
                <section class="panel p-5" [attr.aria-label]="'Cultivos de ' + p.name">
                  <mw-plantings
                    [title]="p.name"
                    [label]="'Añadir cultivo a ' + p.name"
                    [plotId]="p.id"
                    [list]="plantingsOf(p.id)"
                  />
                </section>
              } @empty {
                <mw-state
                  class="panel p-5 lg:col-span-2"
                  title="Esta finca no tiene parcelas"
                  text="Los cultivos se anotan en cada parcela."
                />
              }
            </div>
          }
        }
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
          @if (seesResult()) {
            <mw-result [farmId]="s.id" [plotId]="plot()" [from]="from() ?? ''" [to]="to() ?? ''" />
          } @else {
            <mw-state class="panel p-5" title="Tu puesto no permite ver las ventas ni los costes" />
          }
        }
      }
      @if (bar()?.note; as note) {
        <p class="text-ink-2 mt-3 text-sm">{{ note }}</p>
      }
    } @else if (farm.board.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido abrir esta finca"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else if (!farm.data() || !old.hasValue()) {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state class="panel p-5" kind="loading" />
    } @else if (retired(); as v) {
      <h1 class="title mb-4 text-2xl">{{ v.name }}</h1>
      <div class="panel p-5">
        <mw-state title="Esta finca está archivada" text="Recupérala para volver a ver su ficha." />
        @if (canEdit()) {
          <button class="btn btn-primary mt-4" (click)="restore(v)">Recuperar</button>
        }
      </div>
    } @else {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state class="panel p-5" title="Esta finca no existe" text="Puede que se haya eliminado." />
    }
  `,
})
export class FarmPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<FarmPageId>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly amount = amount;
  protected readonly summary = summary;
  protected readonly longDate = longDate;
  protected readonly yes = Boolean;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly seesResult = computed(() => this.farm.seesSales() || this.session.can('costs.manage'));

  protected readonly site = computed(() => this.farm.sites().find((s) => s.id === this.id()) ?? null);
  private readonly farms = live<FarmView[]>(() => '/api/v1/farms?archived=false');
  /** Sus datos. Las parcelas sin finca forman un grupo que no los tiene. */
  protected readonly view = computed(
    () => (this.farms.hasValue() ? this.farms.value() : []).find((f) => f.id === this.id()) ?? null,
  );
  /** Solo hace falta cuando no está entre las que se usan. */
  protected readonly old = live<FarmView[]>(() =>
    this.farm.data() && !this.site() ? '/api/v1/farms?archived=true' : undefined,
  );
  protected readonly retired = computed(
    () => (this.old.hasValue() ? this.old.value() : []).find((f) => f.id === this.id()) ?? null,
  );
  protected readonly base = computed(() => `/campo/fincas/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...FARM_PAGES.filter((p) => p.id !== 'resultado' || this.seesResult()).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);
  protected readonly subtitle = computed(() =>
    [this.view()?.location, this.farm.size(this.site()!)].filter(Boolean).join(', '),
  );

  protected readonly crops = computed(() => {
    const plots = this.site()?.plots ?? [];
    return areaBy(plots, (p) => p.crop ?? 'Sin cultivo').map((g) => ({
      ...g,
      crop: plots.some((p) => p.crop === g.name) ? g.name : null,
    }));
  });
  protected readonly facts = computed(() => {
    const site = this.site()!;
    const pending = this.farm.pending(site).length;
    const late = this.farm.late(site);
    const irrigated = site.plots.filter((p) => p.irrigation && p.irrigation !== 'secano').length;
    const missing = (label: string, count: number) => ({ label, text: String(count), warn: false, count });
    return [
      { label: 'Parcelas con riego', text: `${irrigated} de ${site.plots.length}`, warn: false },
      {
        label: 'Tareas pendientes',
        text: late ? `${pending}, ${late} ${late === 1 ? 'atrasada' : 'atrasadas'}` : String(pending),
        warn: !!late,
      },
      ...[
        missing('Parcelas sin dibujar', site.plots.filter((p) => !p.ring.length).length),
        missing('Parcelas sin superficie', site.plots.filter((p) => !p.areaHa).length),
      ].filter((m) => m.count),
    ];
  });
  protected readonly pending = computed(() => this.farm.pending(this.site()!).slice(0, 5));

  /** Lo que piden las listas: la parcela elegida o la finca entera. */
  protected readonly plot = computed(() =>
    this.site()?.plots.some((p) => p.id === this.plotId()) ? this.plotId()! : '',
  );
  protected readonly place = computed((): Record<string, string> =>
    this.plot() ? { plotId: this.plot() } : { farmId: this.id() },
  );
  /** Parcela con la que se abren los formularios, si no hay duda de cuál es. */
  private readonly only = computed(() => {
    const plots = this.site()?.plots ?? [];
    return this.plot() || (plots.length === 1 ? plots[0]!.id : '');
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
          link: '/labores/todas',
          query,
        };
      case 'cosechas':
        return {
          ...(register && {
            add: 'Anotar cosecha',
            run: () => this.editors.activity(undefined, { kind: 'cosecha', plotId }),
          }),
          more: 'Buscar por texto o fecha',
          link: '/cosechas/todas',
          query,
        };
      default:
        return null;
    }
  });

  protected readonly activities = live<Page<ActivityView>>(() =>
    this.site() && !this.ver() ? `/api/v1/activities?pageSize=5&farmId=${this.id()}` : undefined,
  );
  protected readonly latest = computed(() =>
    this.activities.hasValue() ? this.activities.value().items : [],
  );
  protected readonly plantings = live<PlantingView[]>(() =>
    this.ver() === 'cultivos' ? '/api/v1/plantings' : undefined,
  );
  private readonly archivedList = live<PlotView[]>(() =>
    this.ver() === 'parcelas' ? '/api/v1/plots?archived=true' : undefined,
  );
  protected readonly archivedPlots = computed(() =>
    (this.archivedList.hasValue() ? this.archivedList.value() : []).filter(
      (p) => (p.farmId ?? 'none') === this.id(),
    ),
  );

  private readonly siteId = computed(() => this.site()?.id);

  constructor() {
    // Campo recuerda la finca que se está viendo: las parcelas y los formularios parten de ella.
    effect(() => {
      const id = this.siteId();
      if (id) untracked(() => this.farm.chooseFarm(id));
    });
  }

  protected plantingsOf(plotId: string) {
    return this.plantings.hasValue() ? this.plantings.value().filter((p) => p.plotId === plotId) : null;
  }
  protected plotDetail(p: PlotView) {
    return [
      p.areaHa ? this.farm.area(p.areaHa) : 'Sin superficie',
      p.irrigation && IRRIGATION_LABELS[p.irrigation].toLowerCase(),
      p.soil && `suelo ${p.soil.toLowerCase()}`,
      p.reference,
      !p.ring.length && 'sin dibujar en el mapa',
    ]
      .filter(Boolean)
      .join(', ');
  }
  protected choosePlot(plotId: string) {
    void this.router.navigate([], { queryParams: { plotId: plotId || null }, queryParamsHandling: 'merge' });
  }
  protected openPlot(plotId: string) {
    this.farm.chooseFarm(this.id());
    this.farm.plotId.set(plotId);
    void this.router.navigate(['/campo/parcelas']);
  }

  protected async edit(v: FarmView) {
    if (!(await this.editors.farmForm(v))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<FarmView[]>('/farms').catch(() => null);
    if (left && !left.some((f) => f.id === v.id)) await this.router.navigate(['/campo/fincas']);
  }
  protected async archive(v: FarmView) {
    if (await this.records.archive(`/farms/${v.id}`, v.name)) await this.router.navigate(['/campo/fincas']);
  }
  protected restore(v: FarmView) {
    return this.records.run('POST', `/farms/${v.id}/restore`, `Recuperado: ${v.name}`);
  }
  protected archivePlot(p: PlotView) {
    return this.records.archive(`/plots/${p.id}`, p.name);
  }
  protected restorePlot(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
}
