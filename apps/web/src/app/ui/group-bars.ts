import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ticks } from '../core/compare';
import { Tip } from './tip';

/** Un color por serie: la primera destaca y las demás se aclaran cuanto más atrás quedan. */
export const FILLS = [
  'var(--mark)',
  'var(--ink-2)',
  'color-mix(in oklab, var(--ink-2) 58%, var(--surface))',
  'color-mix(in oklab, var(--ink-2) 32%, var(--surface))',
];

export interface Group {
  name: string;
  fill: string;
  /** Uno por mes; `null`, sin dato. */
  values: (number | null)[];
}

/** Varias series por mes, con una barra al lado de otra. */
@Component({
  selector: 'mw-group-bars',
  imports: [Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (empty()) {
      <p class="text-ink-2 flex h-56 items-center">{{ none() }}</p>
    } @else {
      <div class="grid h-56 grid-cols-[auto_1fr] gap-x-2 sm:h-64">
        <div class="text-ink-2 relative text-right text-xs tabular-nums" aria-hidden="true">
          @for (t of axis(); track t.value) {
            <!-- El ancho lo da el texto, aunque la marca vaya colocada aparte. -->
            <span class="invisible block h-0">{{ t.text }}</span>
            <span class="absolute right-0 -translate-y-1/2 whitespace-nowrap" [style.top.%]="t.y">{{
              t.text
            }}</span>
          }
        </div>
        <div class="relative">
          @for (t of axis(); track t.value) {
            <div
              class="absolute inset-x-0 border-t"
              [style.border-color]="t.value ? 'var(--line)' : 'var(--ink-2)'"
              [style.top.%]="t.y"
            ></div>
          }
          <ol class="absolute inset-0 flex">
            @for (m of months(); track $index) {
              <li class="group relative min-w-0 flex-1" [mwTip]="m.tip">
                <span class="sr-only">{{ m.tip }}</span>
                <span class="bg-sunken absolute inset-0 hidden group-hover:block" aria-hidden="true"></span>
                <span
                  class="absolute inset-0 flex justify-center gap-px px-px @2xl:gap-0.5 @2xl:px-[12%]"
                  aria-hidden="true"
                >
                  @for (b of m.bars; track b.name) {
                    <span class="relative h-full max-w-6 min-w-0 flex-1">
                      @if (b.height) {
                        <span
                          class="absolute inset-x-0 min-h-0.5"
                          [class]="b.up ? 'rounded-t-[3px]' : 'rounded-b-[3px]'"
                          [style.background]="b.fill"
                          [style.top.%]="b.top"
                          [style.bottom.%]="b.bottom"
                          [style.height.%]="b.height"
                        ></span>
                      }
                    </span>
                  }
                </span>
              </li>
            }
          </ol>
        </div>
      </div>
      <div class="grid grid-cols-[auto_1fr] gap-x-2" aria-hidden="true">
        <span class="invisible h-0 text-xs tabular-nums">{{ widest() }}</span>
        <ol class="text-ink-2 flex pt-2 text-center text-xs">
          @for (l of labels(); track $index) {
            <li class="min-w-0 flex-1">
              {{ l[0] }}<span class="hidden @md:inline">{{ l.slice(1) }}</span>
            </li>
          }
        </ol>
      </div>
    }
  `,
})
export class GroupBars {
  readonly groups = input.required<Group[]>();
  /** Nombre de cada mes. */
  readonly labels = input.required<string[]>();
  readonly write = input.required<(value: number) => string>();
  readonly none = input('Sin datos en estas fechas.');

  private readonly all = computed(() => this.groups().flatMap((g) => g.values.filter((v) => v !== null)));
  protected readonly empty = computed(() => !this.all().some(Boolean));
  private readonly marks = computed(() => ticks(this.all()));
  private readonly y = computed(() => {
    const marks = this.marks();
    const [low, high] = [marks[0]!, marks[marks.length - 1]!];
    return (value: number) => 100 - ((value - low) / (high - low || 1)) * 100;
  });
  protected readonly axis = computed(() =>
    this.marks().map((value) => ({ value, text: this.write()(value), y: this.y()(value) })),
  );
  protected readonly widest = computed(() =>
    this.axis().reduce((a, t) => (t.text.length > a.length ? t.text : a), ''),
  );
  protected readonly months = computed(() =>
    this.labels().map((label, i) => {
      const y = this.y();
      const here = this.groups().map((g) => ({ ...g, value: g.values[i] ?? null }));
      return {
        tip: [
          label,
          ...here.map((g) => `${g.name}: ${g.value === null ? 'sin datos' : this.write()(g.value)}`),
        ].join('\n'),
        bars: here.map(({ name, fill, value }) => ({
          name,
          fill,
          up: (value ?? 0) >= 0,
          // Siempre pegada al cero, aunque sea tan pequeña que solo se vea una línea.
          top: (value ?? 0) >= 0 ? null : y(0),
          bottom: (value ?? 0) >= 0 ? 100 - y(0) : null,
          height: Math.abs(y(value ?? 0) - y(0)),
        })),
      };
    }),
  );
}
