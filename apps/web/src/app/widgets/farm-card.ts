import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { Figures, LandDesign } from '@mowapp/shared';
import { Crops } from '../core/crops';
import { Farm } from '../core/farm';
import { eur, num } from '../core/format';
import { cents, within } from '../core/place';
import { coverOf } from '../core/series';
import type { Site } from '../core/sites';
import { TONE } from '../core/tones';
import { CropTexture } from '../ui/crop-texture';
import { Icon, type IconName } from '../ui/icon';
import { FarmPlan } from './farm-plan';
import { WeatherWidget } from './weather';

/** Cultivos que se nombran. */
const CROPS = 4;

interface Total {
  label: string;
  /** Lo que cabe a la vista. */
  short: string;
  icon: IconName;
  tone: string;
  value: string;
  link: string;
  query: Params;
}

/**
 * Una finca en el Dashboard, en tres partes: qué hay y cuánto da, el plano de sus parcelas y el tiempo. El detalle
 * está dentro de la finca.
 */
@Component({
  selector: 'mw-farm-card',
  imports: [CropTexture, FarmPlan, Icon, RouterLink, WeatherWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel @container/farm block min-w-0', role: 'region', '[attr.aria-label]': 'name()' },
  template: `
    <header class="flex flex-wrap items-center justify-between gap-x-6 px-4 py-1.5">
      <div class="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 class="title text-lg">
          <a
            class="flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
            [routerLink]="['/campo/fincas', site().id]"
            >{{ name() }}<mw-icon name="right" [size]="18"
          /></a>
        </h2>
        <p class="text-ink-2 text-sm">{{ farm.size(site()) }}</p>
      </div>
      <a
        class="flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
        routerLink="/agenda"
        [queryParams]="{ vista: 'lista', farmId: place().farmId }"
        ><mw-icon class="text-ink-2" name="agenda" [size]="18" />{{ tasks().text }}
        @if (tasks().late) {
          <span class="text-danger"
            >{{ tasks().late }} {{ tasks().late === 1 ? 'atrasada' : 'atrasadas' }}</span
          >
        }
      </a>
    </header>
    @if (site().plots.length) {
      <div class="border-line grid border-y @2xl/farm:grid-cols-[17rem_minmax(0,1fr)]">
        <div class="flex flex-col justify-between gap-3 p-4">
          <ul class="grid gap-1.5" aria-label="Cultivos">
            @for (c of crops(); track c.name) {
              <li class="flex items-center gap-2.5 text-sm">
                <mw-crop-texture
                  class="border-line size-7 shrink-0 rounded-[6px] border"
                  [crop]="c.crop"
                  [design]="c.design"
                />
                <span class="min-w-0 flex-1 truncate font-medium">{{ c.name }}</span>
                <span class="text-ink-2 tabular-nums">{{ c.size }}</span>
              </li>
            }
            @if (rest()) {
              <li class="text-ink-2 text-sm">y {{ rest() }} más</li>
            }
          </ul>
          <dl
            class="border-line grid grid-cols-2 gap-x-3 border-t pt-2"
            aria-label="Totales de los últimos 12 meses"
          >
            @for (t of totals(); track t.icon) {
              <div class="flex min-w-0 items-center gap-2">
                <i class="tint grid size-8 shrink-0 place-items-center rounded-md" [style.--tint]="t.tone"
                  ><mw-icon [name]="t.icon" [size]="18"
                /></i>
                <div class="min-w-0">
                  <dt class="sr-only">{{ t.label }}</dt>
                  <dd class="leading-tight">
                    <a
                      class="group flex min-h-11 flex-col justify-center"
                      [routerLink]="t.link"
                      [queryParams]="t.query"
                      [title]="t.label"
                    >
                      <span class="text-ink-2 truncate text-xs" aria-hidden="true">{{ t.short }}</span>
                      <span class="figure whitespace-nowrap underline-offset-4 group-hover:underline">{{
                        t.value
                      }}</span>
                    </a>
                  </dd>
                </div>
              </div>
            }
          </dl>
        </div>
        <mw-farm-plan
          class="border-line min-h-54 rounded-none! max-@2xl/farm:border-t @2xl/farm:border-l"
          [margin]="4"
          [site]="site()"
        />
      </div>
      <mw-weather [site]="site()" />
    } @else {
      <p class="border-line text-ink-2 border-t px-4 py-3 text-sm">
        Al añadir parcelas verás aquí el plano, los cultivos y el tiempo.
      </p>
    }
  `,
})
export class FarmCard {
  readonly site = input.required<Site>();
  /** `null` mientras se cargan. */
  readonly figures = input.required<Figures | null>();
  protected readonly farm = inject(Farm);
  private readonly list = inject(Crops);
  /** Los kilos de cultivos distintos no se parecen: se dice de cuáles o de cuántos son. */
  private harvested(work: { cropId: string | null; harvestKg: number }[]) {
    const ids = new Set(work.filter((w) => w.harvestKg).map((w) => w.cropId));
    if (ids.size !== 1) return ids.size ? `Cosecha, ${ids.size} cultivos` : 'Cosecha';
    const name = this.list.list().find((c) => ids.has(c.id))?.name;
    return name ? `Cosecha de ${name.toLowerCase()}` : 'Cosecha';
  }
  protected readonly name = computed(() => this.farm.nameOf(this.site()));
  protected readonly place = computed(() => this.farm.placeOf(this.site()));
  protected readonly tasks = computed(() => {
    const n = this.farm.pending(this.site()).length;
    const text = n
      ? `${num(n, 0)} ${n === 1 ? 'tarea pendiente' : 'tareas pendientes'}`
      : 'Sin tareas pendientes';
    return { text, late: this.farm.late(this.site()) };
  });
  /** Lo que hay ahora, de más a menos superficie. */
  private readonly grown = computed(() => {
    const groups = new Map<
      string,
      { crop: string | null; name: string; design: LandDesign | null; area: number; plots: number }
    >();
    for (const p of this.site().plots) {
      const g = groups.get(p.crop ?? '') ?? {
        crop: p.crop,
        name: p.crop ?? 'Sin cultivo',
        design: coverOf(p),
        area: 0,
        plots: 0,
      };
      groups.set(p.crop ?? '', { ...g, area: g.area + (p.areaHa ?? 0), plots: g.plots + 1 });
    }
    return [...groups.values()]
      .sort((a, b) => +!a.crop - +!b.crop || b.area - a.area)
      .map((g) => ({
        ...g,
        size: g.area ? this.farm.area(g.area) : g.plots === 1 ? '1 parcela' : `${g.plots} parcelas`,
      }));
  });
  protected readonly crops = computed(() =>
    this.grown().slice(0, this.grown().length > CROPS ? CROPS - 1 : CROPS),
  );
  protected readonly rest = computed(() => this.grown().length - this.crops().length);
  protected readonly totals = computed<Total[]>(() => {
    const all = this.figures();
    const place = this.place();
    const work = within(all?.work ?? [], place);
    const sum = (key: 'minutes' | 'liters' | 'harvestKg') => work.reduce((s, w) => s + w[key], 0);
    const value = (text: string) => (all ? text : '…');
    const summary = { link: '/campo/labores', query: place };
    return [
      {
        label: 'Trabajo',
        short: 'Trabajo',
        icon: 'today',
        tone: TONE.work,
        value: value(`${num(sum('minutes') / 60, 0)} h`),
        ...summary,
      },
      {
        label: 'Riego',
        short: 'Riego',
        icon: 'water',
        tone: TONE.water,
        value: value(`${num(sum('liters') / 1000, 0)} m³`),
        ...summary,
      },
      {
        label: this.harvested(work),
        short: 'Cosecha',
        icon: 'harvest',
        tone: TONE.harvest,
        value: value(`${num(sum('harvestKg'), 0)} kg`),
        link: '/campo/cosechas',
        query: place,
      },
      ...(this.farm.seesSales()
        ? [
            {
              label: 'Ventas',
              short: 'Ventas',
              icon: 'sales' as const,
              tone: TONE.sales,
              value: value(eur(cents(within(all?.sales ?? [], place)))),
              link: '/ventas',
              query: {},
            },
          ]
        : []),
    ];
  });
}
