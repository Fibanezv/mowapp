import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Month } from '../core/series';

/** Barras por mes sin textos, para las tarjetas que llevan a una página. El número va escrito al lado. */
@Component({
  selector: 'mw-mini-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-end gap-1 px-4 pt-4', 'aria-hidden': 'true' },
  template: `@if (!some()) {
      <span class="text-ink-2 m-auto pb-4 text-sm">Nada en 12 meses</span>
    } @else {
      @for (b of bars(); track b.key) {
        <span
          class="min-h-0.5 flex-1 rounded-t-[3px]"
          [style.background]="color()"
          [style.height.%]="b.height"
        ></span>
      }
    }`,
})
export class MiniBars {
  readonly months = input.required<Month[]>();
  readonly color = input('var(--mark)');
  protected readonly some = computed(() => this.months().some((m) => m.value > 0));
  protected readonly bars = computed(() => {
    const max = Math.max(1e-9, ...this.months().map((m) => m.value));
    return this.months().map((m) => ({ key: m.key, height: (Math.max(0, m.value) / max) * 100 }));
  });
}
