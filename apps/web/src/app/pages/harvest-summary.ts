import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { HarvestTotal } from '@mowapp/shared';
import { Crops } from '../core/crops';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { longDate, num, todayIso } from '../core/format';
import { within } from '../core/place';
import { live } from '../core/records';
import { lastYear, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { cardColumns } from '../core/stock';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { type Part, Split } from '../ui/split';
import { State } from '../ui/state';
import { HARVEST_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Metrics } from '../widgets/metrics';
import { type Check, Checks } from './checks';
import { Editors } from './editors';

/** Parcelas que se nombran; las demás están en el detalle. */
const TOP = 8;

/** Lo recogido por cultivos, por meses y por parcelas, y a dónde fue. */
@Component({
  selector: 'mw-harvest-summary',
  imports: [Checks, CropTexture, Icon, Metrics, RouterLink, Scene, Split, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Cosechas</h1>
      @if (session.can('activities.register')) {
        <button class="btn btn-primary" (click)="editors.activity(undefined, { kind: 'cosecha' })">
          <mw-icon name="plus" />Anotar cosecha
        </button>
      }
    </header>
    <mw-tabs label="Cosechas" [tabs]="tabs" />
    @if (totals.hasValue()) {
      @if (cards().length) {
        <ul class="mb-6 grid gap-4 sm:grid-cols-2" [class]="columns()" aria-label="Totales por cultivo">
          @for (c of cards(); track $index) {
            <li class="min-w-0">
              <a
                class="panel group flex h-full flex-col overflow-hidden"
                routerLink="/campo/cosechas/detalle"
                [queryParams]="c.query"
              >
                <mw-crop-texture class="h-24 sm:h-28" wide [crop]="c.crop" [scale]="1.6" />
                <span class="flex flex-1 items-center gap-3 px-4 py-3">
                  <span class="min-w-0 flex-1 leading-snug"
                    ><span class="block font-semibold underline-offset-4 group-hover:underline">{{
                      c.name
                    }}</span
                    ><span class="text-ink-2 block text-sm">{{ c.times }}</span></span
                  >
                  <span class="figure text-xl whitespace-nowrap">{{ c.total }}</span>
                </span>
              </a>
            </li>
          }
        </ul>
      } @else if (bare()) {
        <mw-state
          class="panel mb-6 p-5"
          title="No hay cosechas en los últimos 12 meses"
          text="Cuando anotes una verás aquí su cantidad, su parcela y a dónde fue."
        >
          <mw-scene name="harvest" />
        </mw-state>
      }
      @if (cards().length || !bare()) {
        <mw-metrics
          class="mb-4"
          by="crop"
          show="harvest"
          [cropId]="cropId() ?? ''"
          [farmId]="farmId() ?? ''"
          [plotId]="plotId() ?? ''"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
        />
        <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
          <mw-tile title="A dónde fue" [note]="span()">
            <ul>
              @for (t of shown(); track $index) {
                <li class="border-line border-t py-4 last:pb-0">
                  <p class="mb-3 flex items-baseline justify-between gap-3">
                    <span class="font-medium">{{ t.name }}</span><span
                      class="font-medium whitespace-nowrap tabular-nums"
                      >{{ t.total }}</span
                    >
                  </p>
                  <mw-split [parts]="t.parts" />
                  @if (t.qualities) {
                    <p class="text-ink-2 mt-2 text-sm">Calidad: {{ t.qualities }}</p>
                  }
                </li>
              } @empty {
                <li class="text-ink-2">No hay cosechas en estas fechas.</li>
              }
            </ul>
          </mw-tile>
          <div class="grid min-w-0 gap-4">
            <mw-tile title="Por parcela" [note]="span()">
              <ul>
                @for (p of byPlot(); track p.id) {
                  <li class="border-line border-t">
                    <a
                      class="group flex min-h-11 items-center justify-between gap-3"
                      routerLink="/campo/cosechas/detalle"
                      [queryParams]="p.query"
                      ><span class="underline-offset-4 group-hover:underline">{{ p.name }}</span
                      ><span class="text-right whitespace-nowrap tabular-nums"
                        ><span class="text-ink-2 mr-3 text-sm">{{ p.yield }}</span
                        ><span class="font-medium">{{ p.total }}</span></span
                      ></a
                    >
                  </li>
                } @empty {
                  <li class="text-ink-2">No hay cosechas en kilos en estas fechas.</li>
                }
              </ul>
            </mw-tile>
            <mw-checks [checks]="checks()" />
          </div>
        </div>
      }
    } @else if (totals.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cosechas"
        action="Reintentar"
        (act)="totals.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class HarvestSummaryPage {
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly cropId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly farm = inject(Farm);
  private readonly crops = inject(Crops);
  protected readonly tabs = HARVEST_TABS;

  private readonly place = computed(() => {
    const [farmId, plotId, cropId] = [this.farmId(), this.plotId(), this.cropId()];
    return { ...(farmId && { farmId }), ...(plotId && { plotId }), ...(cropId && { cropId }) };
  });
  private readonly chosen = computed(() => readPeriod(this.from(), this.to()));
  private readonly range = computed(() => this.chosen() ?? lastYear(todayIso()));
  /** Sin filtros. */
  protected readonly bare = computed(() => !this.chosen() && !Object.keys(this.place()).length);
  protected readonly span = computed(() => {
    const { from, to } = this.range();
    return this.chosen() ? `${longDate(from)} – ${longDate(to)}` : 'Últimos 12 meses';
  });
  protected readonly totals = live<HarvestTotal[]>(() => ({
    url: '/api/v1/activities/harvests',
    params: { ...this.range(), ...this.place() },
  }));
  /** Las tarjetas son de todo el año: no cambian con los filtros, que están debajo. */
  private readonly year = live<HarvestTotal[]>(() => ({
    url: '/api/v1/activities/harvests',
    params: { ...lastYear(todayIso()) },
  }));
  private readonly work = figures(() => this.range());

  private readonly write = (n: number, unit: string) => `${num(n, n < 10 ? 2 : 0)} ${unit}`.trim();
  protected readonly cards = computed(() => {
    const all = this.year.hasValue() ? this.year.value() : [];
    return [...all]
      .sort((a, b) => b.harvests - a.harvests)
      .slice(0, 8)
      .map((t) => {
        const id = this.crops.list().find((c) => c.name === t.crop)?.id;
        const query: Params = { ...lastYear(todayIso()), ...(id ? { cropId: id } : {}) };
        return {
          crop: t.crop,
          name: t.crop ?? 'Sin cultivo indicado',
          times: `${num(t.harvests)} en 12 meses`,
          total: this.write(t.quantity, t.unit),
          query,
        };
      });
  });
  protected readonly columns = computed(() => cardColumns(this.cards().length));

  protected readonly shown = computed(() =>
    this.totals.value()!.map((t) => ({
      name: t.crop ?? 'Sin cultivo indicado',
      total: this.write(t.quantity, t.unit),
      parts: [
        { name: 'Almacén', value: t.stored, text: this.write(t.stored, t.unit) },
        ...t.destinations.map((d): Part => ({
          name: d.name ?? 'Sin destino anotado',
          value: d.quantity,
          text: this.write(d.quantity, t.unit),
          tone: d.name ? 'out' : 'unknown',
        })),
      ],
      qualities: t.qualities
        .flatMap((q) => (q.name ? [`${q.name} (${this.write(q.quantity, t.unit)})`] : []))
        .join(', '),
    })),
  );
  protected readonly byPlot = computed(() => {
    const rows = within(this.work.shown()?.work ?? [], this.place());
    return this.farm
      .plots()
      .map((p) => {
        const kg = within(rows, { plotId: p.id }).reduce((s, w) => s + w.harvestKg, 0);
        return {
          id: p.id,
          name: p.name,
          kg,
          total: `${num(kg)} kg`,
          yield: p.areaHa ? this.farm.perArea(kg, p.areaHa) : '',
          query: { ...this.range(), ...this.place(), plotId: p.id },
        };
      })
      .filter((p) => p.kg)
      .sort((a, b) => b.kg - a.kg)
      .slice(0, TOP);
  });

  protected readonly checks = computed((): Check[] =>
    this.totals.value()!.flatMap((t) => {
      const lost = t.destinations.find((d) => !d.name);
      if (!lost) return [];
      const id = this.crops.list().find((c) => c.name === t.crop)?.id;
      return [
        {
          id: `${t.crop} ${t.unit}`,
          name: t.crop ?? 'Sin cultivo indicado',
          text: `${this.write(lost.quantity, t.unit)} sin guardar ni destino anotado`,
          link: '/campo/cosechas/detalle',
          query: { ...this.range(), ...this.place(), ...(id && { cropId: id }) },
          warn: false,
        },
      ];
    }),
  );
}
