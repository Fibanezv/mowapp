import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ticks } from '../core/compare';
import { Tip } from './tip';

/** Trazos, del primero al cuarto. Se distinguen también sin color. */
export const STROKES = [
  { color: 'var(--mark)', width: 3, dash: '' },
  { color: 'var(--ink-2)', width: 2, dash: '' },
  { color: 'var(--ink-2)', width: 2, dash: '7 4' },
  { color: 'var(--ink-2)', width: 2, dash: '2 4' },
];

export interface Line {
  name: string;
  /** Qué trazo lleva. Es suyo aunque se oculten otras. */
  stroke: number;
  /** Uno por mes; `null`, sin dato. */
  values: (number | null)[];
}

/** Varias series por mes en los mismos ejes. */
@Component({
  selector: 'mw-lines',
  imports: [Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (empty()) {
      <p class="text-ink-2 flex h-64 items-center">{{ none() }}</p>
    } @else {
      <div class="grid h-64 grid-cols-[auto_1fr] gap-x-2 sm:h-80">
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
          <svg
            class="absolute inset-0 size-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            @for (l of drawn(); track l.name) {
              <path
                fill="none"
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
                [attr.d]="l.path"
                [attr.stroke]="l.color"
                [attr.stroke-width]="l.width"
                [attr.stroke-dasharray]="l.dash || null"
              />
            }
          </svg>
          <ol class="absolute inset-0 flex">
            @for (m of months(); track $index) {
              <li class="group relative min-w-0 flex-1" [mwTip]="m.tip">
                <span class="sr-only">{{ m.tip }}</span>
                <span
                  class="absolute inset-y-0 left-1/2 hidden border-l group-hover:block"
                  style="border-color: var(--ink-2)"
                  aria-hidden="true"
                ></span>
                @for (d of m.dots; track d.name) {
                  <span
                    class="absolute left-1/2 size-2.5 -translate-1/2 rounded-full border-2 group-hover:block"
                    [class.hidden]="!d.last"
                    style="border-color: var(--surface)"
                    [style.background]="d.color"
                    [style.top.%]="d.y"
                    aria-hidden="true"
                  ></span>
                }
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
export class Lines {
  readonly lines = input.required<Line[]>();
  /** Nombre de cada mes. */
  readonly labels = input.required<string[]>();
  readonly write = input.required<(value: number) => string>();
  /** Color del primer trazo. */
  readonly color = input(STROKES[0]!.color);
  readonly none = input('Sin datos en estas fechas.');

  private readonly all = computed(() => this.lines().flatMap((l) => l.values.filter((v) => v !== null)));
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
  protected readonly drawn = computed(() => {
    const count = this.labels().length;
    return this.lines().map((l) => {
      const stroke = STROKES[l.stroke]!;
      let pen = 'M';
      const path = l.values
        .map((v, i) => {
          if (v === null) {
            pen = 'M';
            return '';
          }
          const step = `${pen}${(((i + 0.5) / count) * 100).toFixed(2)} ${this.y()(v).toFixed(2)}`;
          pen = 'L';
          return step;
        })
        .join('');
      return { ...stroke, name: l.name, path, color: l.stroke ? stroke.color : this.color() };
    });
  });
  protected readonly months = computed(() =>
    this.labels().map((label, i) => {
      const here = this.lines().flatMap((l) => {
        const value = l.values[i];
        return value === null || value === undefined ? [] : [{ ...l, value }];
      });
      return {
        tip: [label, ...here.map((l) => `${l.name}: ${this.write()(l.value)}`)].join('\n'),
        dots: here.map((l) => ({
          name: l.name,
          y: this.y()(l.value),
          color: l.stroke ? STROKES[l.stroke]!.color : this.color(),
          last: l.values.slice(i + 1).every((v) => v === null),
        })),
      };
    }),
  );
}
