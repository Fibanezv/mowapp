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
    <ul class="grid gap-4 sm:grid-cols-2" [class]="cards().length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'">
      @for (c of cards(); track c.title) {
        <li class="panel flex min-w-0 flex-col p-5">
          <h3>
            <a
              class="group -my-1.5 flex min-h-11 items-center gap-2.5 font-semibold"
              [routerLink]="c.link"
              [queryParams]="c.query"
            >
              <span
                class="bg-accent text-on-accent grid size-8 shrink-0 place-items-center rounded-md"
                aria-hidden="true"
                ><mw-icon [name]="c.icon" [size]="18"
              /></span>
              <span class="flex-1 underline-offset-4 group-hover:underline">{{ c.title }}</span>
              <mw-icon class="text-ink-2" name="right" [size]="18" />
            </a>
          </h3>
          <p class="figure mt-3 text-3xl whitespace-nowrap">{{ c.total }}</p>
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
  /** Si alguna lleva varias líneas, todas dejan el mismo sitio y los gráficos quedan a la par. */
  protected readonly tall = computed(() => this.cards().some((c) => c.legend.length));
}
