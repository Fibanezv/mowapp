import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { CampaignView, CropView } from '@mowapp/shared';
import type { Good } from '../art/goods';
import { areaBy, currentCampaign } from '../core/areas';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { dayDiff, longDate, num, todayIso } from '../core/format';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Amounts } from '../ui/amounts';
import { CropTexture } from '../ui/crop-texture';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { PlotDrawing, PlotPlan } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Metrics } from '../widgets/metrics';
import { PageTitle } from '../shell/page-title';

interface Access {
  label: string;
  value: string;
  note: string;
  link: string;
}
interface Check {
  label: string;
  count: number;
  link: string;
  query?: Params;
  warn?: boolean;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Campo de un vistazo: entradas a sus páginas, reparto de la superficie y actividad. */
@Component({
  selector: 'mw-field-summary',
  imports: [
    Amounts,
    CropTexture,
    Goods,
    Icon,
    Metrics,
    PageTitle,
    PlotDrawing,
    PlotPlan,
    RouterLink,
    Scene,
    State,
    Tabs,
    Tile,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center">
      <h1 mwTitle>Campo</h1>
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />
    @if (farm.data()) {
      <nav class="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-5" aria-label="Páginas de Campo">
        @for (a of accesses(); track a.link) {
          <a
            class="panel group flex min-w-0 flex-col overflow-hidden last:max-xl:col-span-2"
            [routerLink]="a.link"
          >
            <span class="border-line flex h-24 items-stretch border-b bg-(--land) sm:h-28" aria-hidden="true">
              @switch (a.link) {
                @case ('/campo/fincas') {
                  @for (s of plans(); track s.id) {
                    <svg class="min-w-0 flex-1 p-3" [attr.viewBox]="'-1 -1 102 ' + (s.scene.height + 2)">
                      @for (shape of s.scene.shapes; track shape.plot.id) {
                        <g [mwPlot]="shape" [scale]="2.2" />
                      }
                    </svg>
                  }
                }
                @case ('/campo/parcelas') {
                  <span class="flex min-w-0 flex-1 items-center justify-center gap-3 px-3">
                    @for (s of samples(); track s.plot.id) {
                      <mw-plot-plan class="h-16 min-w-0 flex-1 sm:h-20" [shape]="s" [scale]="1.8" />
                    }
                  </span>
                }
                @case ('/campo/cultivos') {
                  @for (c of inUse().slice(0, 4); track c) {
                    <mw-crop-texture class="min-w-0 flex-1" [crop]="c" />
                  }
                }
                @case ('/campo/cosechas') {
                  @for (g of picked(); track g.name) {
                    <mw-goods class="min-w-0 flex-1" [item]="g" />
                  }
                }
                @default {
                  @if (progress(); as p) {
                    <span class="flex min-w-0 flex-1 flex-col justify-center gap-2 px-4 text-sm sm:px-5">
                      <span class="truncate font-semibold">{{ campaign()!.name }}</span>
                      <span class="bg-surface block h-2.5 overflow-hidden rounded-full"
                        ><span class="bg-primary block h-full" [style.width.%]="p.share"></span
                      ></span>
                      <span class="text-ink-2">{{ p.left }}</span>
                    </span>
                  }
                }
              }
            </span>
            <span class="flex flex-1 items-center gap-3 px-4 py-3 sm:px-5">
              <span class="figure text-3xl">{{ a.value }}</span>
              <span class="min-w-0 flex-1 leading-snug"
                ><span class="block font-semibold underline-offset-4 group-hover:underline">{{
                  a.label
                }}</span
                ><span class="text-ink-2 block text-sm">{{ a.note }}</span></span
              >
              <mw-icon class="text-ink-2 max-sm:hidden xl:max-2xl:hidden" name="right" [size]="18" />
            </span>
          </a>
        }
      </nav>
      @if (farm.plots().length) {
        <mw-metrics
          class="mb-4"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
          [farmId]="farmId() ?? ''"
          [plotId]="plotId() ?? ''"
        />
        <div class="grid items-start gap-4" [class.lg:grid-cols-[1.7fr_1fr]]="farm.many() || checks().length">
          <mw-tile title="Superficie por cultivo" [note]="total()">
            <ul class="grid gap-x-10 2xl:grid-cols-2">
              @for (c of byCrop(); track c.name) {
                <li class="border-line flex items-center gap-4 border-t py-2.5">
                  <mw-crop-texture class="size-12 shrink-0 rounded-md" [crop]="c.crop" [scale]="2.2" />
                  <div class="min-w-0 flex-1">
                    <p class="flex items-baseline justify-between gap-3">
                      <span class="font-medium">{{ c.name }}</span><span
                        class="whitespace-nowrap tabular-nums"
                        ><span class="font-medium">{{ c.text }}</span
                        ><span class="text-ink-2 ml-2 inline-block w-10 text-right text-sm"
                          >{{ c.share }} %</span
                        ></span
                      >
                    </p>
                    <p class="text-ink-2 truncate text-sm">{{ c.plots }}</p>
                  </div>
                </li>
              }
            </ul>
          </mw-tile>
          <div class="grid min-w-0 gap-4">
            @if (farm.many()) {
              <mw-tile title="Superficie por finca" [note]="total()"
                ><mw-amounts [items]="byFarm()"
              /></mw-tile>
            }
            @if (checks().length) {
              <mw-tile title="Por revisar">
                <ul>
                  @for (c of checks(); track c.label) {
                    <li class="border-line border-t">
                      <a
                        class="flex min-h-11 items-center justify-between gap-3 underline-offset-4 hover:underline"
                        [routerLink]="c.link"
                        [queryParams]="c.query"
                        ><span>{{ c.label }}</span
                        ><span class="font-medium tabular-nums" [class.text-danger]="c.warn">{{
                          c.count
                        }}</span></a
                      >
                    </li>
                  }
                </ul>
              </mw-tile>
            }
          </div>
        </div>
      } @else {
        <mw-state
          class="panel p-5"
          title="Todavía no hay parcelas"
          text="Al añadir la primera verás aquí su superficie, sus cultivos y su actividad."
        >
          <mw-scene name="plots" />
        </mw-state>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido cargar el campo"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class FieldSummaryPage {
  readonly from = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly tabs = FIELD_TABS;

  protected readonly campaigns = live<CampaignView[]>(() => '/api/v1/campaigns');
  private readonly crops = live<CropView[]>(() => '/api/v1/crops?archived=false');
  protected readonly campaign = computed(() =>
    this.campaigns.hasValue() ? currentCampaign(this.campaigns.value(), todayIso()) : null,
  );

  private readonly area = computed(() => this.farm.plots().reduce((sum, p) => sum + (p.areaHa ?? 0), 0));
  protected readonly total = computed(() => this.farm.area(this.area()));
  protected readonly byCrop = computed(() => {
    const plots = this.farm.plots();
    return areaBy(plots, (p) => p.crop ?? 'Sin cultivo').map((g) => {
      const own = plots.filter((p) => (p.crop ?? 'Sin cultivo') === g.name);
      return {
        name: g.name,
        crop: own[0]!.crop,
        text: this.farm.area(g.areaHa),
        share: num((g.areaHa / (this.area() || 1)) * 100, 0),
        plots: own.map((p) => p.name).join(', '),
      };
    });
  });
  protected readonly inUse = computed(() => this.byCrop().flatMap((c) => c.crop ?? []));
  protected readonly byFarm = computed(() => {
    const names = new Map(this.farm.sites().flatMap((s) => s.plots.map((p) => [p.id, s.name] as const)));
    return areaBy(this.farm.plots(), (p) => names.get(p.id)!).map((g) => ({
      name: g.name,
      value: g.areaHa,
      text: this.farm.area(g.areaHa),
      detail: count(g.plots, 'parcela', 'parcelas'),
    }));
  });

  /** Lo que se dibuja en las tarjetas: las primeras fincas y las parcelas más grandes. */
  protected readonly plans = computed(() =>
    this.farm
      .sites()
      .filter((s) => s.scene.shapes.length)
      .slice(0, 2),
  );
  protected readonly samples = computed(() =>
    [...this.farm.shapes().values()].sort((a, b) => (b.plot.areaHa ?? 0) - (a.plot.areaHa ?? 0)).slice(0, 3),
  );
  private readonly year = figures(() => lastYear(todayIso()));
  private readonly harvests = computed(
    () => this.year.shown()?.work.filter((w) => w.kind === 'cosecha') ?? [],
  );
  /** Lo que más veces se ha recogido; si no hay nada, lo que está plantado. */
  protected readonly picked = computed(() => {
    const times = (id: string) =>
      this.harvests().reduce((sum, w) => sum + (w.cropId === id ? w.count : 0), 0);
    const cut = (this.crops.hasValue() ? this.crops.value() : [])
      .map((c) => ({ name: c.name, times: times(c.id) }))
      .filter((c) => c.times)
      .sort((a, b) => b.times - a.times)
      .map((c) => c.name);
    return (cut.length ? cut : this.inUse())
      .slice(0, 3)
      .map((name): Good => ({ name, category: 'cosecha', unit: 'kg', crop: name }));
  });
  /** Cuánto ha pasado de la campaña y cuánto queda. */
  protected readonly progress = computed(() => {
    const c = this.campaign();
    if (!c) return null;
    if (!c.startDate || !c.endDate) return { share: 0, left: 'Sin fechas' };
    const share = (-dayDiff(c.startDate) / (dayDiff(c.endDate, c.startDate) || 1)) * 100;
    return {
      share: Math.min(100, Math.max(0, share)),
      left: share < 0 ? `Empieza el ${longDate(c.startDate)}` : `Hasta el ${longDate(c.endDate)}`,
    };
  });

  protected readonly accesses = computed<Access[]>(() => {
    const farms = this.farm.data()?.farms.length ?? 0;
    const plots = this.farm.plots();
    const campaigns = this.campaigns.hasValue() ? this.campaigns.value() : null;
    return [
      { label: 'Fincas', value: num(farms), note: this.total(), link: '/campo/fincas' },
      {
        label: 'Parcelas',
        value: num(plots.length),
        note: `${num(plots.filter((p) => p.crop).length)} con cultivo`,
        link: '/campo/parcelas',
      },
      {
        label: 'Cultivos',
        value: this.crops.hasValue() ? num(this.crops.value().length) : '–',
        note: `${num(this.inUse().length)} en uso`,
        link: '/campo/cultivos',
      },
      {
        label: 'Campañas',
        value: campaigns ? num(campaigns.length) : '–',
        note: campaigns ? count(campaigns.filter((c) => !c.closed).length, 'abierta', 'abiertas') : '',
        link: '/campo/campanas',
      },
      {
        label: 'Cosechas',
        value: this.year.shown() ? num(this.harvests().reduce((sum, w) => sum + w.count, 0)) : '–',
        note: 'En 12 meses',
        link: '/campo/cosechas',
      },
    ];
  });

  protected readonly checks = computed<Check[]>(() => {
    const plots = this.farm.plots();
    const late = this.farm.sites().reduce((sum, s) => sum + this.farm.late(s), 0);
    const all: Check[] = [
      { label: 'Tareas atrasadas', count: late, link: '/agenda', query: { vista: 'lista' }, warn: true },
      {
        label: 'Parcelas sin cultivo',
        count: plots.filter((p) => !p.crop).length,
        link: '/campo/parcelas',
      },
      {
        label: 'Parcelas sin dibujar en el mapa',
        count: plots.filter((p) => !p.ring.length).length,
        link: '/campo/parcelas',
      },
      {
        label: 'Parcelas sin superficie',
        count: plots.filter((p) => !p.areaHa).length,
        link: '/campo/parcelas',
      },
    ];
    return all.filter((c) => c.count);
  });
}
