import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import {
  ACTIVITY_LABELS,
  type ActivityKind,
  type ActivityView,
  type Page,
  type WorkFigure,
} from '@mowapp/shared';
import { TONE } from '../core/tones';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { longDate, num, todayIso } from '../core/format';
import { within } from '../core/place';
import { live } from '../core/records';
import { lastYear, monthly, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon, type IconName } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Tabs, WORK_TABS } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Tip } from '../ui/tip';
import { PageTitle } from '../shell/page-title';
import { Metrics } from '../widgets/metrics';
import { amount, summary } from './activity-text';
import { Editors } from './editors';

const ICONS: Record<ActivityKind, IconName> = {
  labor: 'work',
  riego: 'water',
  insumo: 'sack',
  cosecha: 'harvest',
  incidencia: 'alert',
};
const NAMES: Record<ActivityKind, string> = {
  labor: 'Labores de campo',
  riego: 'Riegos',
  insumo: 'Tratamientos',
  cosecha: 'Cosechas',
  incidencia: 'Incidencias',
};
/** En qué orden salen: primero lo que se hace en el campo y al final lo que ha ido mal. */
const TONES: Record<ActivityKind, string> = {
  labor: TONE.work,
  riego: TONE.water,
  insumo: TONE.material,
  cosecha: TONE.harvest,
  incidencia: TONE.expense,
};
const KINDS: ActivityKind[] = ['labor', 'riego', 'insumo', 'cosecha', 'incidencia'];
const DETAIL = '/campo/labores/detalle';
/** Parcelas que se nombran. */
const TOP = 8;
const add = (rows: WorkFigure[], of: (w: WorkFigure) => number) => rows.reduce((s, w) => s + of(w), 0);
const short = (n: number, unit: string) => `${num(n, n < 10 ? 1 : 0)} ${unit}`;
const times = (n: number) => (n === 1 ? '1 vez' : `${num(n)} veces`);

/** Todo lo que se hace en el campo, por tipos, por meses y por parcelas, y lo último anotado. */
@Component({
  selector: 'mw-work-summary',
  imports: [Icon, Metrics, PageTitle, RouterLink, Scene, State, Tabs, Tile, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Labores</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity()">
          <mw-icon name="plus" />Anotar labor
        </button>
      }
    </header>
    <mw-tabs label="Labores" [tabs]="tabs" />
    @if (year.shown()) {
      @if (nothing()) {
        <mw-state
          class="panel p-5"
          title="No hay labores en los últimos 12 meses"
          text="Cuando anotes una labor, un riego, un tratamiento, una cosecha o una incidencia, lo verás aquí."
        >
          <mw-scene name="work" />
        </mw-state>
      } @else {
        <nav class="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5" aria-label="Tipos de labor">
          @for (k of kinds(); track k.kind) {
            <a
              class="panel group flex min-w-0 flex-col p-4 max-lg:last:col-span-2"
              [routerLink]="k.link"
              [queryParams]="k.query"
            >
              <span class="flex items-center gap-2.5">
                <span
                  class="tint grid size-8 shrink-0 place-items-center rounded-md"
                  [style.--tint]="tones[k.kind]"
                  aria-hidden="true"
                  ><mw-icon [name]="k.icon" [size]="18"
                /></span>
                <span class="min-w-0 flex-1 font-semibold underline-offset-4 group-hover:underline">{{
                  k.name
                }}</span>
              </span>
              <span class="mt-3 flex flex-wrap items-baseline gap-x-2"
                ><span class="figure text-3xl">{{ k.count }}</span
                ><span class="text-ink-2 text-sm">en 12 meses</span></span
              >
              <span class="text-ink-2 mt-1 text-sm">{{ k.note }}</span>
            </a>
          }
        </nav>
        <mw-metrics
          class="mb-4"
          show="work"
          [farmId]="farmId() ?? ''"
          [plotId]="plotId() ?? ''"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
        />
        <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
          <div class="grid min-w-0 gap-4">
            <mw-tile title="Calendario de labores" [note]="span()">
              @if (calendar().rows.length) {
                <div
                  class="relative -mx-1 overflow-x-auto px-1 pb-1"
                  tabindex="0"
                  role="region"
                  aria-label="Labores por mes"
                >
                  <table class="w-full table-fixed border-separate border-spacing-0.5 text-sm tabular-nums">
                    <caption class="sr-only">
                      Veces que se ha hecho cada tipo de labor en cada mes
                    </caption>
                    <thead>
                      <tr class="text-ink-2 text-xs">
                        <th class="w-9 text-left sm:w-32" scope="col"><span class="sr-only">Tipo</span></th>
                        @for (m of calendar().months; track m.key) {
                          <th class="min-w-5 pb-1 font-normal" scope="col">
                            {{ m.label[0] }}<span class="max-sm:sr-only">{{ m.label.slice(1) }}</span>
                          </th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (r of calendar().rows; track r.kind) {
                        <tr>
                          <th class="text-left font-medium" scope="row">
                            <span class="flex items-center gap-2"
                              ><i
                                class="tint grid size-7 shrink-0 place-items-center rounded-md"
                                [style.--tint]="tones[r.kind]"
                                ><mw-icon [name]="r.icon" [size]="16" /></i
                              ><span class="max-sm:sr-only">{{ r.name }}</span></span
                            >
                          </th>
                          @for (c of r.cells; track $index) {
                            <td
                              class="h-10 rounded-[4px] text-center"
                              [style.background]="c.fill"
                              [mwTip]="c.tip"
                            >
                              {{ c.count || '' }}
                            </td>
                          }
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="text-ink-2">No hay labores en estas fechas.</p>
              }
            </mw-tile>
            <mw-tile title="Últimas labores" [link]="detail" [query]="query()">
              <ul>
                @for (a of latest(); track a.id) {
                  <li class="border-line border-t">
                    <button
                      class="enabled:hover:bg-sunken rounded-plot -mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 px-2 py-2 text-left leading-snug"
                      [disabled]="!a.editable"
                      (click)="editors.activity(a)"
                    >
                      <i
                        class="tint grid size-8 shrink-0 place-items-center rounded-md"
                        [style.--tint]="tones[a.kind]"
                        ><mw-icon [name]="icons[a.kind]" [size]="18"
                      /></i>
                      <span class="min-w-0 flex-1"
                        ><span class="block font-medium">{{ summary(a) }}</span
                        ><span class="text-ink-2 text-sm"
                          >{{ labels[a.kind] }}, {{ a.plotName }}, {{ day(a.date) }}</span
                        ></span
                      >
                      <span class="text-sm font-medium whitespace-nowrap tabular-nums">{{ amount(a) }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="text-ink-2">No hay labores en estas fechas.</li>
                }
              </ul>
            </mw-tile>
          </div>
          <div class="grid min-w-0 gap-4">
            <mw-tile title="Por parcela" [note]="span()">
              <ul>
                @for (p of byPlot(); track p.id) {
                  <li class="border-line border-t">
                    <a
                      class="group flex min-h-11 items-center justify-between gap-3"
                      [routerLink]="detail"
                      [queryParams]="p.query"
                      ><span class="min-w-0 underline-offset-4 group-hover:underline">{{ p.name }}</span
                      ><span class="text-right whitespace-nowrap tabular-nums"
                        ><span class="text-ink-2 mr-3 text-sm">{{ p.hours }}</span
                        ><span class="font-medium">{{ p.count }}</span></span
                      ></a
                    >
                  </li>
                } @empty {
                  <li class="text-ink-2">No hay labores en estas fechas.</li>
                }
              </ul>
            </mw-tile>
            @if (troubles().length) {
              <mw-tile title="Incidencias" [link]="detail" [query]="{ kind: 'incidencia' }">
                <ul>
                  @for (a of troubles(); track a.id) {
                    <li class="border-line border-t py-3 leading-snug last:pb-0">
                      <p class="font-medium">{{ summary(a) }}</p>
                      <p class="text-ink-2 text-sm">{{ a.plotName }}, {{ day(a.date) }}</p>
                    </li>
                  }
                </ul>
              </mw-tile>
            }
          </div>
        </div>
      }
    } @else if (year.failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="year.retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class WorkSummaryPage {
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly farm = inject(Farm);
  protected readonly tabs = WORK_TABS;
  protected readonly labels = ACTIVITY_LABELS;
  protected readonly icons = ICONS;
  protected readonly tones = TONES;
  protected readonly detail = DETAIL;
  protected readonly summary = summary;
  protected readonly amount = amount;
  protected readonly day = longDate;

  private readonly place = computed(() => {
    const [farmId, plotId] = [this.farmId(), this.plotId()];
    return { ...(farmId && { farmId }), ...(plotId && { plotId }) };
  });
  private readonly chosen = computed(() => readPeriod(this.from(), this.to()));
  private readonly range = computed(() => this.chosen() ?? lastYear(todayIso()));
  protected readonly span = computed(() => {
    const { from, to } = this.range();
    return this.chosen() ? `${longDate(from)} – ${longDate(to)}` : 'Últimos 12 meses';
  });
  protected readonly query = computed((): Params => ({ ...this.range(), ...this.place() }));

  /** Las tarjetas de arriba son de todo el año: no cambian con los filtros, que están debajo. */
  protected readonly year = figures(() => lastYear(todayIso()));
  private readonly data = figures(() => this.range());
  private readonly work = computed(() => within(this.data.shown()?.work ?? [], this.place()));
  protected readonly nothing = computed(
    () => !this.year.shown()!.work.length && !this.chosen() && !Object.keys(this.place()).length,
  );

  protected readonly kinds = computed(() => {
    const { work } = this.year.shown()!;
    return KINDS.map((kind) => {
      const own = work.filter((w) => w.kind === kind);
      const hours = add(own, (w) => w.minutes) / 60;
      const water = add(own, (w) => w.liters) / 1000;
      const kg = add(own, (w) => w.harvestKg);
      const done = kind === 'riego' && water ? short(water, 'm³') : kg ? short(kg, 'kg') : '';
      const plots = new Set(own.map((w) => w.plotId)).size;
      return {
        kind,
        icon: ICONS[kind],
        name: NAMES[kind],
        count: num(add(own, (w) => w.count)),
        note:
          [done, hours && short(hours, 'h')].filter(Boolean).join(' y ') ||
          (plots ? (plots === 1 ? 'En una parcela' : `En ${plots} parcelas`) : 'Nada anotado'),
        link: kind === 'cosecha' ? '/campo/cosechas' : DETAIL,
        query: kind === 'cosecha' ? {} : { ...lastYear(todayIso()), kind },
      };
    });
  });

  /** Cuántas veces se hace cada cosa cada mes. */
  protected readonly calendar = computed(() => {
    const range = this.data.shown()?.range ?? this.range();
    const months = monthly([], range, () => 0);
    const rows = KINDS.flatMap((kind) => {
      const own = this.work().filter((w) => w.kind === kind);
      if (!own.length) return [];
      const counts = monthly(own, range, (w) => w.count);
      const minutes = monthly(own, range, (w) => w.minutes);
      const liters = monthly(own, range, (w) => w.liters);
      const peak = Math.max(...counts.map((m) => m.value));
      const color = TONES[kind];
      return [
        {
          kind,
          icon: ICONS[kind],
          name: ACTIVITY_LABELS[kind],
          cells: counts.map((m, i) => {
            const share = m.value / peak;
            const extra = [
              minutes[i]!.value ? short(minutes[i]!.value / 60, 'h') : '',
              liters[i]!.value ? short(liters[i]!.value / 1000, 'm³') : '',
            ].filter(Boolean);
            return {
              count: m.value,
              tip: [`${ACTIVITY_LABELS[kind]}, ${m.label}`, m.value ? times(m.value) : 'Nada', ...extra].join(
                '\n',
              ),
              // Nunca tan intenso que no se lea el número con el color del texto.
              fill: m.value
                ? `color-mix(in oklab, ${color} ${Math.round(14 + share * 41)}%, var(--surface))`
                : 'var(--sunken)',
            };
          }),
        },
      ];
    });
    return { months, rows };
  });

  protected readonly byPlot = computed(() =>
    this.farm
      .plots()
      .map((p) => {
        const own = within(this.work(), { plotId: p.id });
        const [count, minutes] = [add(own, (w) => w.count), add(own, (w) => w.minutes)];
        return {
          id: p.id,
          name: p.name,
          times: count,
          count: times(count),
          hours: minutes ? short(minutes / 60, 'h') : '',
          query: { ...this.query(), plotId: p.id },
        };
      })
      .filter((p) => p.times)
      .sort((a, b) => b.times - a.times)
      .slice(0, TOP),
  );

  private readonly recent = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: { ...this.query(), sort: '-date', pageSize: 6 },
  }));
  protected readonly latest = computed(() => (this.recent.hasValue() ? this.recent.value().items : []));
  private readonly wrong = live<Page<ActivityView>>(() => ({
    url: '/api/v1/activities',
    params: { ...this.query(), kind: 'incidencia', sort: '-date', pageSize: 4 },
  }));
  protected readonly troubles = computed(() => (this.wrong.hasValue() ? this.wrong.value().items : []));
}
