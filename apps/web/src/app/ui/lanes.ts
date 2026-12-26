import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Month } from '../core/series';
import { Icon, type IconName } from './icon';
import { Tip } from './tip';

export interface Lane {
  name: string;
  /** Una cifra que la resume. */
  note: string;
  icon?: IconName;
  color: string;
  months: Month[];
  describe: (value: number) => string;
}

/** Varias series en un mismo gráfico: una fila para cada una, sobre los mismos meses. */
@Component({
  selector: 'mw-lanes',
  imports: [Icon, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  styles: `
    .row {
      display: grid;
      column-gap: 1.5rem;
      row-gap: 0.5rem;
    }
    @container (min-width: 48rem) {
      .row {
        grid-template-columns: 13rem minmax(0, 1fr);
      }
    }
  `,
  template: `
    <ul class="flex flex-col gap-5">
      @for (l of rows(); track l.name) {
        <li class="row items-end">
          <div class="flex min-w-0 items-baseline justify-between gap-3 @3xl:block @3xl:pb-1">
            <p class="flex min-w-0 items-center gap-1.5 font-medium">
              @if (l.icon) {
                <mw-icon [name]="l.icon" [size]="18" />
              }
              {{ l.name }}
            </p>
            <p class="text-ink-2 text-right text-sm tabular-nums @3xl:text-left">{{ l.note }}</p>
          </div>
          <ol class="border-line flex h-18 border-b" [class]="gap()" [attr.aria-label]="l.name">
            @for (b of l.bars; track b.key) {
              <li class="flex min-w-0 flex-1 items-end" [mwTip]="b.tip">
                <span class="sr-only">{{ b.text }}</span>
                <span
                  class="block w-full rounded-t-[4px]"
                  [style.background]="l.color"
                  [style.height.%]="b.h"
                ></span>
              </li>
            }
          </ol>
        </li>
      }
    </ul>
    <div class="row" aria-hidden="true">
      <span class="hidden @3xl:block"></span>
      <div class="text-ink-2 flex text-center text-xs" [class]="gap()">
        @for (m of months(); track m.key) {
          <span class="min-w-0 flex-1"
            >{{ m.label[0]
            }}<span [class]="months().length > 12 ? 'hidden' : 'hidden @2xs:inline'">{{
              m.label.slice(1)
            }}</span></span
          >
        }
      </div>
    </div>
  `,
})
export class Lanes {
  readonly lanes = input.required<Lane[]>();
  protected readonly months = computed(() => this.lanes()[0]?.months ?? []);
  protected readonly gap = computed(() =>
    this.months().length > 12 ? 'gap-px @2xs:gap-1' : 'gap-1.5 @3xl:gap-3',
  );
  protected readonly rows = computed(() => {
    return this.lanes().map((l) => {
      const max = Math.max(1e-9, ...l.months.map((m) => m.value));
      return {
        ...l,
        bars: l.months.map((m, i) => {
          const month = `${m.label} ${m.key.slice(0, 4)}`;
          return {
            key: m.key,
            h: (m.value / max) * 100,
            text: `${month}: ${l.describe(m.value)}`,
            // Al pasar por un mes se leen todas las filas.
            tip: [month, ...this.lanes().map((o) => `${o.name}: ${o.describe(o.months[i]!.value)}`)].join(
              '\n',
            ),
          };
        }),
      };
    });
  });
}
