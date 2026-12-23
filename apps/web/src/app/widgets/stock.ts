import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { num } from '../core/format';
import { Tile } from '../ui/tile';

/** Existencias. La barra llega al final con tres veces el mínimo y la marca señala ese mínimo. */
@Component({
  selector: 'mw-stock',
  imports: [Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Almacén" [note]="low() ? low() + ' bajo mínimo' : 'Todo sobre el mínimo'">
      <ul class="flex flex-1 flex-col justify-between gap-3">
        @for (s of rows(); track s.id) {
          <li>
            <p class="flex items-baseline justify-between gap-3">
              <span class="font-medium">{{ s.name }}</span>
              <span class="whitespace-nowrap tabular-nums">{{ num(s.quantity) }} {{ s.unit }}</span>
            </p>
            @if (s.min) {
              <div class="bg-sunken relative mt-1.5 h-1.5 rounded-full" aria-hidden="true">
                <div
                  class="h-full rounded-full"
                  [style.width.%]="s.level"
                  [style.background]="s.low ? 'var(--danger)' : 'var(--mark)'"
                ></div>
                <div class="absolute -top-0.5 h-2.5 w-px" style="left: 33.3%; background: var(--ink)"></div>
              </div>
            }
            <p class="mt-1 text-sm" [class]="s.low ? 'text-danger font-semibold' : 'text-ink-2'">
              {{
                s.min
                  ? (s.low ? 'Por debajo del mínimo: ' : 'Mínimo: ') + num(s.min) + ' ' + s.unit
                  : 'Sin mínimo'
              }}
            </p>
          </li>
        }
      </ul>
    </mw-tile>
  `,
})
export class StockWidget {
  private readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly rows = computed(() =>
    (this.farm.data()?.stock ?? [])
      .map((s) => ({
        ...s,
        low: s.quantity < s.min,
        level: Math.min(100, (s.quantity / (s.min * 3 || 1)) * 100),
      }))
      .sort((a, b) => Number(b.low) - Number(a.low)),
  );
  protected readonly low = computed(() => this.rows().filter((s) => s.low).length);
}
