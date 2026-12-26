import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Month } from '../core/series';
import { Tip } from './tip';

/** Barras por mes. `extra` se apila encima de la serie principal y `beside` va a su lado, en gris. */
@Component({
  selector: 'mw-bars',
  imports: [Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (empty()) {
      <p class="text-ink-2 flex h-32 items-center">{{ none() }}</p>
    } @else {
      <ol
        class="flex"
        [class]="
          (tall() ? 'h-60 sm:h-84 ' : 'h-32 ') + (bars().length > 12 ? 'gap-px @2xs:gap-1' : 'gap-1.5')
        "
      >
        @for (b of bars(); track b.key) {
          <li class="flex min-w-0 flex-1 flex-col" [mwTip]="b.tip">
            <span class="sr-only">{{ b.tip }}</span>
            <div
              class="flex min-h-0 flex-1 items-end justify-center gap-px border-b"
              style="border-color: var(--line)"
            >
              @if (b.h || b.extraH || !b.sideH) {
                <div class="flex h-full w-full max-w-6 min-w-0 flex-col justify-end gap-0.5">
                  @if (b.extraH) {
                    <div
                      class="rounded-t-[4px] border"
                      [style.background]="
                        extraColor() || 'color-mix(in oklab, ' + color() + ' 28%, var(--surface))'
                      "
                      [style.border-color]="extraColor() || color()"
                      [style.height.%]="b.extraH"
                    ></div>
                  }
                  @if (b.h) {
                    <div
                      [class.rounded-t-[4px]]="!b.extraH"
                      [style.background]="color()"
                      [style.height.%]="b.h"
                    ></div>
                  }
                </div>
              }
              @if (b.sideH) {
                <div
                  class="w-full max-w-6 min-w-0 rounded-t-[4px]"
                  style="background: var(--ink-2)"
                  [style.height.%]="b.sideH"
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
  readonly beside = input<Month[]>([]);
  /** Más alto, cuando es el gráfico principal de la página. */
  readonly tall = input(false, { transform: booleanAttribute });
  readonly color = input('var(--mark)');
  /** El de `extra`. Si no se indica, el mismo color más claro. */
  readonly extraColor = input('');
  /** Mensaje cuando no hay nada que dibujar. */
  readonly none = input('Sin datos en este periodo.');
  protected readonly empty = computed(
    () => ![...this.months(), ...this.extra(), ...this.beside()].some((m) => m.value > 0),
  );
  /** Texto del detalle de cada mes. */
  readonly describe = input.required<(value: number, extra: number, beside: number) => string>();
  protected readonly bars = computed(() => {
    const rows = this.months().map((m, i) => ({
      ...m,
      plus: this.extra()[i]?.value ?? 0,
      side: this.beside()[i]?.value ?? 0,
    }));
    const max = Math.max(1e-9, ...rows.map((m) => Math.max(m.value + m.plus, m.side)));
    return rows.map((m) => ({
      key: m.key,
      label: m.label,
      h: (m.value / max) * 96,
      extraH: (m.plus / max) * 96,
      sideH: (m.side / max) * 96,
      tip: `${m.label} ${m.key.slice(0, 4)}\n${this.describe()(m.value, m.plus, m.side)}`,
    }));
  });
}
