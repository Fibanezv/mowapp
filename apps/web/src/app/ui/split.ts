import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PALE, TONE } from '../core/tones';

export interface Part {
  name: string;
  value: number;
  text: string;
  /** `rest`: lo que queda; `out`: lo que ya no está; `unknown`: lo que no se sabe. */
  /** Un color propio, en lugar del de `tone`. */
  fill?: string;
  tone?: 'main' | 'rest' | 'out' | 'unknown';
}
const FILLS = {
  main: TONE.sales,
  rest: PALE,
  out: 'var(--ink-2)',
  unknown: 'repeating-linear-gradient(135deg, var(--ink-2) 0 2px, var(--sunken) 2px 6px)',
};

/** Una cantidad repartida en partes. Debajo, el nombre y el valor de cada una. */
@Component({
  selector: 'mw-split',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <!-- Con una sola parte, una barra siempre llena no dice nada. -->
    <div class="mb-3 flex h-5 gap-0.5" [class.hidden]="shown().length === 1" aria-hidden="true">
      @for (p of shown(); track p.name) {
        <span
          class="min-w-1 border first:rounded-l-[4px] last:rounded-r-[4px]"
          [style.flex-grow]="p.value"
          [style.background]="p.fill"
          [style.border-color]="p.edge"
        ></span>
      } @empty {
        <span class="bg-sunken flex-1 rounded-[4px]"></span>
      }
    </div>
    <ul class="flex flex-wrap gap-x-6 gap-y-1 text-sm">
      @for (p of shown(); track p.name) {
        <li class="flex items-center gap-2">
          <i
            class="size-3 shrink-0 rounded-[2px] border"
            [style.background]="p.fill"
            [style.border-color]="p.edge"
          ></i
          ><span>{{ p.name }}</span
          ><span class="font-medium whitespace-nowrap tabular-nums">{{ p.text }}</span>
        </li>
      }
    </ul>
  `,
})
export class Split {
  readonly parts = input.required<Part[]>();
  protected readonly shown = computed(() =>
    this.parts()
      .filter((p) => p.value > 0)
      .map((p) => {
        const tone = p.tone ?? 'main';
        return {
          ...p,
          fill: p.fill ?? FILLS[tone],
          edge: p.fill ?? (tone === 'out' || tone === 'unknown' ? 'var(--ink-2)' : 'var(--mark)'),
        };
      }),
  );
}
