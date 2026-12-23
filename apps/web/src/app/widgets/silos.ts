import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { num } from '../core/format';
import { Icon } from '../ui/icon';
import { Tile, type TableData } from '../ui/tile';
import { Tip } from '../ui/tip';

/** Existencias como depósitos. La marca está en el mínimo; lleno equivale a tres veces el mínimo. */
@Component({
  selector: 'mw-silos',
  imports: [Tile, Tip, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    .tank {
      background: var(--sunken);
      clip-path: polygon(0 9%, 50% 0, 100% 9%, 100% 100%, 0 100%);
    }
    .fill {
      background: repeating-linear-gradient(0deg, transparent 0 5px, rgb(255 255 255 / 0.2) 5px 7px)
        var(--c-trufa);
      transform-origin: bottom;
      animation: fill 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
      transition: height 0.5s;
    }
    .low .fill {
      background-color: var(--c-vina);
    }
    .none .fill {
      background-color: var(--c-otro);
    }
    @keyframes fill {
      from {
        transform: scaleY(0);
      }
    }
  `,
  template: `
    <mw-tile title="Almacén" [note]="note()" [table]="table()">
      <ul class="flex min-h-0 flex-1 gap-2 overflow-x-auto">
        @for (s of silos(); track s.id) {
          <li class="flex min-w-13 flex-1 flex-col" [class.low]="s.low" [class.none]="!s.min" [mwTip]="s.tip">
            <div class="tank relative min-h-20 flex-1">
              <div class="fill absolute inset-x-0 bottom-0" [style.height.%]="s.level"></div>
              @if (s.min) {
                <div
                  class="absolute inset-x-0 border-t-2 border-dashed"
                  style="bottom: 30%; border-color: var(--ink)"
                ></div>
              }
              @if (s.low) {
                <mw-icon class="absolute inset-x-0 top-1/3 justify-center" name="alert" [size]="22" />
              }
            </div>
            <p class="mt-2 leading-none font-bold whitespace-nowrap tabular-nums">
              {{ num(s.quantity) }} {{ s.unit }}
            </p>
            <p class="narrow text-ink-2 mt-1 line-clamp-2 min-h-9 text-sm leading-tight">
              @if (s.low) {
                <span class="sr-only">Bajo mínimo:</span>
              }
              {{ s.name }}
            </p>
          </li>
        }
      </ul>
    </mw-tile>
  `,
})
export class SilosWidget {
  private readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly silos = computed(() =>
    (this.farm.data()?.stock ?? []).map((s) => ({
      ...s,
      low: s.quantity < s.min,
      // La marca del mínimo queda al 30 % y el tope visible al 90 %.
      level: s.min ? Math.min(90, (s.quantity / s.min) * 30) : 60,
      tip: `${s.name}: ${num(s.quantity)} ${s.unit}\n${s.min ? `Mínimo: ${num(s.min)} ${s.unit}` : 'Sin mínimo fijado'}`,
    })),
  );
  protected readonly note = computed(() => {
    const low = this.silos().filter((s) => s.low).length;
    return low
      ? `${low} por debajo del mínimo (línea de puntos)`
      : 'Todo por encima del mínimo (línea de puntos)';
  });
  protected readonly table = computed<TableData>(() => ({
    head: ['Producto', 'Existencias', 'Mínimo'],
    rows: this.silos().map((s) => [
      s.name,
      `${num(s.quantity)} ${s.unit}`,
      s.min ? `${num(s.min)} ${s.unit}` : '–',
    ]),
  }));
}
