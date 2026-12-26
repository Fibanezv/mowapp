import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Month } from '../core/series';
import { Tip } from './tip';

/** Barras por mes. `extra` se apila encima de la serie principal. */
@Component({
  selector: 'mw-bars',
  imports: [Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (empty()) {
      <p class="text-ink-2 flex items-center" [class]="tall() ? 'h-60' : 'h-32'">{{ none() }}</p>
    } @else {
      <ol
        class="flex"
        [class]="
          (tall() ? 'h-60 ' : 'h-32 ') +
          (bars().length > 12 ? 'gap-px @2xs:gap-1' : tall() ? 'gap-1.5 @3xl:gap-3' : 'gap-1.5')
        "
      >
        @for (b of bars(); track b.key) {
          <li class="flex min-w-0 flex-1 flex-col" [mwTip]="b.tip">
            <span class="sr-only">{{ b.tip }}</span>
            <div
              class="flex min-h-0 flex-1 flex-col items-center justify-end gap-0.5 border-b"
              style="border-color: var(--line)"
            >
              @if (tall() && b.h && bars().length <= 12) {
                <span
                  class="mb-0.5 hidden text-sm font-medium whitespace-nowrap tabular-nums @3xl:block"
                  aria-hidden="true"
                  >{{ b.text }}</span
                >
              }
              @if (b.extraH) {
                <div
                  class="w-full max-w-6 rounded-t-[4px] border"
                  style="background: var(--mark-soft); border-color: var(--mark)"
                  [style.height.%]="b.extraH"
                ></div>
              }
              @if (b.h) {
                <div
                  class="w-full"
                  [class.max-w-6]="!tall()"
                  [class.rounded-t-[4px]]="!b.extraH"
                  [style.background]="color()"
                  [style.height.%]="b.h"
                ></div>
              }
            </div>
            <span class="text-ink-2 pt-1 text-center text-xs" aria-hidden="true"
              >{{ b.label[0]
              }}<span [class]="bars().length > 12 ? 'hidden' : 'hidden @2xs:inline'">{{
                b.label.slice(1)
              }}</span></span
            >
          </li>
        }
      </ol>
    }
  `,
})
export class Bars {
  readonly months = input.required<Month[]>();
  readonly extra = input<Month[]>([]);
  readonly color = input('var(--mark)');
  /** Gráfico grande, con la cifra de cada mes escrita si cabe. */
  readonly tall = input(false, { transform: booleanAttribute });
  /** Mensaje cuando no hay nada que dibujar. */
  readonly none = input('Sin datos en este periodo.');
  protected readonly empty = computed(() => ![...this.months(), ...this.extra()].some((m) => m.value > 0));
  /** Texto del detalle de cada mes. */
  readonly describe = input.required<(value: number, extra: number) => string>();
  protected readonly bars = computed(() => {
    const rows = this.months().map((m, i) => ({ ...m, plus: this.extra()[i]?.value ?? 0 }));
    const max = Math.max(1e-9, ...rows.map((m) => m.value + m.plus));
    return rows.map((m) => ({
      key: m.key,
      label: m.label,
      // En el grande queda sitio arriba para la cifra.
      h: (m.value / max) * (this.tall() ? 88 : 96),
      text: this.describe()(m.value, m.plus),
      extraH: (m.plus / max) * 96,
      tip: `${m.label} ${m.key.slice(0, 4)}\n${this.describe()(m.value, m.plus)}`,
    }));
  });
}
