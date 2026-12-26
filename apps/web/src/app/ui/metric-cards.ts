import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { Month } from '../core/series';
import { Bars } from './bars';
import { Icon, type IconName } from './icon';

export interface MetricCard {
  title: string;
  icon: IconName;
  total: string;
  /** El mes más alto. */
  note: string;
  /** Lo cobrado, lo pendiente y los costes, que se dibujan juntos. */
  legend: { label: string; text: string; fill: string; edge: string }[];
  months: Month[];
  extra: Month[];
  beside: Month[];
  color: string;
  /** El de lo que va encima de cada barra; sin él, el mismo más claro. */
  extraColor?: string;
  /** Lo que había un año antes. */
  before?: string;
  none: string;
  describe: (value: number, extra: number, beside: number) => string;
  parts: { name: string; text: string }[];
  link: string;
  query: Params;
}
/** Tarjetas de cifras por meses, con su total, su gráfico y su reparto. Son las mismas en toda la aplicación. */
@Component({
  selector: 'mw-metric-cards',
  imports: [Bars, Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (nothing()) {
      <div class="panel flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
        <div class="flex items-center gap-3">
          <span class="flex gap-1.5" aria-hidden="true">
            @for (c of cards(); track c.title) {
              <span class="tint size-8" [style.--tint]="c.color"
                ><mw-icon [name]="c.icon" [size]="18"
              /></span>
            }
          </span>
          <p>Nada en estas fechas.</p>
        </div>
        <ng-content />
      </div>
    }
    <!-- En el móvil se pasan de lado: una debajo de otra ocupaban varias pantallas. -->
    <ul
      class="relative max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:scroll-px-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-2 gap-4 sm:grid sm:grid-cols-2"
      [class]="cards().length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
      [hidden]="nothing()"
    >
      @for (c of cards(); track c.title) {
        <li class="panel flex min-w-0 flex-col p-5 max-sm:w-[86%] max-sm:shrink-0 max-sm:snap-start">
          <h3>
            <a
              class="group -my-1.5 flex min-h-11 items-center gap-2.5 font-semibold"
              [routerLink]="c.link"
              [queryParams]="c.query"
            >
              <span class="tint size-8" [style.--tint]="c.color" aria-hidden="true"
                ><mw-icon [name]="c.icon" [size]="18"
              /></span>
              <span class="flex-1 underline-offset-4 group-hover:underline">{{ c.title }}</span>
              <mw-icon class="text-ink-2" name="right" [size]="18" />
            </a>
          </h3>
          <p class="figure mt-3 text-3xl whitespace-nowrap">{{ c.total }}</p>
          @if (c.before) {
            <p class="text-ink-2 mt-1 text-sm">{{ c.before }}</p>
          } @else if (compared()) {
            <p class="text-ink-2 mt-1 text-sm">Un año antes: nada</p>
          }
          <div class="text-ink-2 mt-1.5 mb-5 flex flex-col text-sm" [class.sm:min-h-15]="tall()">
            @for (l of c.legend; track l.label) {
              <p class="flex items-center gap-1.5">
                <i
                  class="size-2.5 rounded-[2px] border"
                  [style.border-color]="l.edge"
                  [style.background]="l.fill"
                ></i
                >{{ l.label }}<span class="text-ink ml-auto font-medium tabular-nums">{{ l.text }}</span>
              </p>
            } @empty {
              <p>{{ c.note }}</p>
            }
          </div>
          <mw-bars
            [beside]="c.beside"
            [color]="c.color"
            [extraColor]="c.extraColor ?? ''"
            [none]="c.none"
            [months]="c.months"
            [extra]="c.extra"
            [describe]="c.describe"
          />
          @if (c.parts.length) {
            <dl class="mt-4 text-sm">
              @for (p of c.parts; track p.name) {
                <div class="border-line flex items-baseline justify-between gap-3 border-t py-2">
                  <dt class="min-w-0">{{ p.name }}</dt>
                  <dd class="font-medium whitespace-nowrap tabular-nums">{{ p.text }}</dd>
                </div>
              }
            </dl>
          }
        </li>
      }
    </ul>
  `,
})
export class MetricCards {
  readonly cards = input.required<MetricCard[]>();
  /** Si alguna se compara, todas dejan ese sitio. */
  protected readonly compared = computed(() => this.cards().some((c) => c.before));
  /** Sin nada en ninguna, una línea en vez de varias tarjetas vacías. */
  protected readonly nothing = computed(() =>
    this.cards().every((c) => ![...c.months, ...c.extra, ...c.beside].some((m) => m.value)),
  );
  /** Si alguna lleva varias líneas, todas dejan el mismo sitio y los gráficos quedan a la par. */
  protected readonly tall = computed(() => this.cards().some((c) => c.legend.length));
}
