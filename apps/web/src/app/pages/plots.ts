import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ACTIVITY_LABELS,
  type ActivityView,
  IRRIGATION_LABELS,
  type Page,
  PLANTING_LABELS,
  type PlantingView,
  type PlotView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { longDate, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { FarmPlans } from '../widgets/farm-plans';
import { FiguresPanel } from '../widgets/figures';
import { PlacePicker } from '../widgets/place';
import { TaskRow } from '../widgets/task-row';
import { WeatherSource, WeatherWidget } from '../widgets/weather';
import { amount, summary } from './activity-text';
import { Editors } from './editors';

@Component({
  selector: 'mw-plots',
  imports: [
    FarmPlans,
    FiguresPanel,
    Icon,
    PlacePicker,
    PlotPlan,
    RouterLink,
    Scene,
    State,
    Tabs,
    TaskRow,
    WeatherSource,
    WeatherWidget,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Parcelas</h1>
      @if (canEdit()) {
        <a class="btn btn-primary" routerLink="/campo/parcelas/nueva"><mw-icon name="plus" />Nueva parcela</a>
      }
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />
    @if (farm.data()) {
      @if (farm.many() || archived().length) {
        <div class="mb-4 flex flex-wrap items-end gap-3">
          <mw-place [plots]="false" [farmId]="farm.farmId()" (changed)="farm.chooseFarm($event.farmId)" />
          @if (archived().length) {
            <button
              class="btn btn-quiet"
              [attr.aria-expanded]="showArchived()"
              (click)="showArchived.set(!showArchived())"
            >
              Archivadas ({{ archived().length }})
            </button>
          }
        </div>
      }
      @if (showArchived() && archived().length) {
        <ul class="panel mb-4" aria-label="Parcelas archivadas">
          @for (p of archived(); track p.id) {
            <li
              class="border-line flex min-h-14 flex-wrap items-center gap-3 border-b px-4 py-2 last:border-0"
            >
              <span class="flex-1 font-medium">{{ p.name }}</span>
              <span class="text-ink-2 text-sm">{{ p.areaHa ? farm.area(p.areaHa) : 'Sin superficie' }}</span>
              @if (canEdit()) {
                <button class="btn btn-quiet" [attr.aria-label]="'Recuperar ' + p.name" (click)="restore(p)">
                  Recuperar
                </button>
              }
            </li>
          }
        </ul>
      }
      @if (!farm.plots().length) {
        <div class="panel p-5">
          <mw-state
            title="Todavía no hay parcelas"
            text="Añade la primera y dibuja su contorno sobre la foto aérea."
          >
            <mw-scene name="plots" />
          </mw-state>
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-[1fr_21rem]">
          <mw-farm-plans class="min-h-72 content-stretch lg:min-h-[29rem]" />
          <ul class="panel overflow-auto lg:h-0 lg:min-h-full" aria-label="Lista de parcelas">
            @for (r of rows(); track r.plot?.id ?? r.site.id) {
              @if (r.plot; as p) {
                <li class="border-line border-b last:border-0">
                  <button
                    class="flex min-h-[4.2rem] w-full items-center gap-3 px-4 py-2 text-left"
                    [class]="farm.plotId() === p.id ? 'bg-accent text-on-accent' : 'hover:bg-sunken'"
                    [attr.aria-pressed]="farm.plotId() === p.id"
                    (click)="farm.toggle(p.id)"
                  >
                    @if (shapes().get(p.id); as s) {
                      <mw-plot-plan class="h-11 w-14" [shape]="s" [scale]="3" />
                    } @else {
                      <span class="text-ink-2 grid h-11 w-14 place-items-center"
                        ><mw-icon name="plots"
                      /></span>
                    }
                    <span class="min-w-0 flex-1 leading-snug"
                      ><span class="block font-medium">{{ p.name }}</span
                      ><span class="text-sm opacity-80">{{ p.crop ?? 'Sin cultivo' }}</span></span
                    >
                    <span class="text-sm whitespace-nowrap tabular-nums">{{
                      p.areaHa ? farm.area(p.areaHa) : ''
                    }}</span>
                  </button>
                </li>
              } @else {
                <li class="border-line border-b px-4 py-2">
                  <h2 class="title text-sm">{{ r.site.name }}</h2>
                  @if (!r.site.plots.length) {
                    <p class="text-ink-2 text-sm">Sin parcelas</p>
                  }
                </li>
              }
            } @empty {
              <li class="p-5"><mw-state title="Esta finca no tiene parcelas" /></li>
            }
          </ul>
        </div>
      }
      @if (farm.plot(); as p) {
        <section class="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]" [attr.aria-label]="'Ficha de ' + p.name">
          <div class="panel p-5 lg:self-start">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="title text-xl">{{ p.name }}</h2>
              @if (canEdit()) {
                <div class="flex gap-2">
                  <a class="btn btn-quiet" [routerLink]="['/campo/parcelas', p.id]">Editar</a>
                  <button class="btn btn-quiet" (click)="archive(p)">Archivar</button>
                </div>
              }
            </div>
            @if (shapes().get(p.id); as s) {
              <mw-plot-plan class="my-4 h-64" [shape]="s" />
            } @else {
              <p class="text-ink-2 my-4">Sin dibujar en el mapa.</p>
            }
            <dl class="text-sm">
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f[0] }}</dt>
                  <dd class="text-right font-medium">{{ f[1] }}</dd>
                </div>
              }
            </dl>
            @if (p.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ p.notes }}</p>
            }
            @if (canEdit() && removable()) {
              <button class="btn text-danger mt-2 -ml-4" (click)="remove(p)">Eliminar parcela</button>
            }
          </div>
          <div class="grid content-start gap-4 md:grid-cols-2">
            <div class="panel p-5 md:col-span-2">
              <header class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
                <h2 class="title">Cultivos</h2>
                @if (canEdit()) {
                  <button class="btn btn-quiet" (click)="editors.planting(undefined, p.id)">
                    <mw-icon name="plus" [size]="18" />Añadir cultivo
                  </button>
                }
              </header>
              <ul>
                @for (c of crops(); track c.id) {
                  <li class="border-line flex min-h-14 items-center gap-3 border-t py-2">
                    <div class="min-w-0 flex-1 leading-snug">
                      <p class="font-medium">{{ c.crop }}{{ c.variety ? ', ' + c.variety : '' }}</p>
                      <p class="text-ink-2 text-sm">{{ plantingDetail(c) }}</p>
                    </div>
                    <span class="text-sm" [class]="c.status === 'active' ? 'font-semibold' : 'text-ink-2'">{{
                      plantingLabels[c.status]
                    }}</span>
                    @if (canEdit() && !c.locked) {
                      <button
                        class="btn btn-quiet btn-icon"
                        [attr.aria-label]="'Editar ' + c.crop"
                        (click)="editors.planting(c, p.id)"
                      >
                        <mw-icon name="edit" [size]="18" />
                      </button>
                    }
                  </li>
                } @empty {
                  @if (plantings.hasValue()) {
                    <li class="text-ink-2 border-line border-t py-3">Sin cultivos anotados.</li>
                  }
                }
              </ul>
            </div>
            <div class="panel p-5 md:col-span-2">
              <header class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
                <h2 class="title">Últimas labores</h2>
                @if (session.can('activities.register')) {
                  <button class="btn btn-quiet" (click)="editors.activity()">
                    <mw-icon name="plus" [size]="18" />Anotar labor
                  </button>
                }
              </header>
              <ol>
                @for (a of history(); track a.id) {
                  <li class="border-line grid grid-cols-[6.5rem_1fr_auto] gap-3 border-t py-2 text-sm">
                    <span class="text-ink-2 tabular-nums">{{ longDate(a.date) }}</span>
                    <span
                      ><span class="font-medium">{{ labels[a.kind] }}.</span>
                      {{ a.notes || a.inputs.length ? summary(a) : '' }}</span
                    >
                    <span class="tabular-nums">{{ amount(a) }}</span>
                  </li>
                } @empty {
                  @if (activities.hasValue()) {
                    <li class="text-ink-2 border-line border-t py-3">Sin labores anotadas.</li>
                  }
                }
              </ol>
              @if (total() > history().length) {
                <a
                  class="mt-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                  routerLink="/labores"
                  [queryParams]="{ plotId: p.id }"
                  >Ver las {{ num(total()) }} labores</a
                >
              }
            </div>
          </div>
          <mw-figures
            class="lg:col-span-2"
            [label]="figuresLabel()"
            [place]="{ plotId: p.id }"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
          />
        </section>
      } @else if (only(); as s) {
        <section class="mt-4" [attr.aria-label]="'Ficha de ' + farm.nameOf(s)">
          <div class="panel mb-4 grid gap-x-8 gap-y-3 p-5 sm:grid-cols-[1fr_20rem]">
            <div>
              <h2 class="title text-xl">{{ farm.nameOf(s) }}</h2>
              <p class="text-ink-2">{{ farm.size(s) }}</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <a class="btn btn-quiet" routerLink="/agenda" [queryParams]="farm.place()">Tareas</a>
                <a class="btn btn-quiet" routerLink="/labores" [queryParams]="farm.place()">Labores</a>
                <a class="btn btn-quiet" routerLink="/labores/cosechas" [queryParams]="farm.place()"
                  >Cosechas</a
                >
              </div>
              @if (pending().length) {
                <h3 class="title mt-5 mb-1">Próximas tareas</h3>
                <ul class="-mx-2">
                  @for (t of pending(); track t.id) {
                    <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
                  }
                </ul>
              }
            </div>
            <div>
              <mw-weather class="bg-sunken" [site]="s" />
              <mw-weather-source class="mt-2" />
            </div>
          </div>
          <mw-figures
            [label]="figuresLabel()"
            [place]="farm.placeOf(s)"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
          />
        </section>
      } @else if (farm.plots().length) {
        <p class="text-ink-2 mt-4">Elige una finca o una parcela para ver su ficha.</p>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se han podido cargar las parcelas"
        text="Comprueba que el servidor está en marcha."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class PlotsPage {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  protected readonly tabs = FIELD_TABS;
  protected readonly labels = ACTIVITY_LABELS;
  protected readonly plantingLabels = PLANTING_LABELS;
  protected readonly longDate = longDate;
  protected readonly num = num;
  protected readonly amount = amount;
  protected readonly summary = summary;
  /** Fechas de los gráficos de la finca o de la parcela. */
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly figuresLabel = computed(() =>
    this.farm.seesSales() ? 'Horas, riego y ventas' : 'Horas y riego',
  );
  /** La finca que se está viendo, si es solo una. */
  protected readonly only = computed(() => {
    const [site, ...rest] = this.farm.visible();
    return site?.plots.length && !rest.length ? site : null;
  });
  /** Las primeras tareas de la finca. Vienen ordenadas por fecha. */
  protected readonly pending = computed(() =>
    this.farm
      .tasks()
      .filter((t) => t.status !== 'done')
      .slice(0, 3),
  );
  protected readonly showArchived = signal(false);
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  private readonly archivedList = live<PlotView[]>(() => '/api/v1/plots?archived=true');
  protected readonly archived = computed(() =>
    this.archivedList.hasValue() ? this.archivedList.value() : [],
  );
  private readonly query = (path: string) => {
    const id = this.farm.plot()?.id;
    return id ? `/api/v1/${path}plotId=${id}` : undefined;
  };
  protected readonly plantings = live<PlantingView[]>(() => this.query('plantings?'));
  protected readonly crops = computed(() => (this.plantings.hasValue() ? this.plantings.value() : []));
  protected readonly activities = live<Page<ActivityView>>(() => this.query('activities?pageSize=8&'));
  protected readonly history = computed(() =>
    this.activities.hasValue() ? this.activities.value().items : [],
  );
  protected readonly total = computed(() => (this.activities.hasValue() ? this.activities.value().total : 0));
  /** Solo se ofrece borrar lo que se creó por error y nunca se ha usado. */
  protected readonly removable = computed(
    () =>
      this.plantings.hasValue() &&
      this.activities.hasValue() &&
      !this.crops().length &&
      !this.total() &&
      !this.farm.tasks().length,
  );

  protected readonly shapes = this.farm.shapes;
  /** Las parcelas, con el nombre de su finca delante si se ven varias. */
  protected readonly rows = computed(() => {
    const sites = this.farm.visible();
    return sites.flatMap((site) => [
      ...(sites.length > 1 ? [{ site, plot: null }] : []),
      ...site.plots.map((plot) => ({ site, plot })),
    ]);
  });
  protected readonly facts = computed(() => {
    const p = this.farm.plot();
    if (!p) return [];
    const rows: [string, string | null | undefined][] = [
      ['Superficie', p.areaHa ? this.farm.area(p.areaHa, 2) : 'Sin anotar'],
      ['Finca', this.farm.plotSite()?.id === 'none' ? null : this.farm.plotSite()?.name],
      ['Riego', p.irrigation && IRRIGATION_LABELS[p.irrigation]],
      ['Suelo', p.soil],
      ['Referencia', p.reference],
      ['Lugar', p.location],
    ];
    return rows.filter(([, value]) => value);
  });

  protected plantingDetail(p: PlantingView) {
    return [
      p.campaign,
      p.plantedAt && `${p.status === 'planned' ? 'previsto para el' : 'desde el'} ${longDate(p.plantedAt)}`,
      p.finishedAt && `hasta el ${longDate(p.finishedAt)}`,
      p.plantCount && `${num(p.plantCount)} plantas`,
      p.spacing && `marco ${p.spacing}`,
    ]
      .filter(Boolean)
      .join(', ');
  }
  protected async archive(p: PlotView) {
    if (await this.records.archive(`/plots/${p.id}`, p.name)) this.farm.plotId.set(null);
  }
  protected restore(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
  protected async remove(p: PlotView) {
    if (await this.records.remove(`/plots/${p.id}`, `la parcela ${p.name}`)) this.farm.plotId.set(null);
  }
}
