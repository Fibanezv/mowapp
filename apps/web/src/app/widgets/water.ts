import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { num, shortDate, todayIso } from '../core/format';
import { waterWeeks } from '../core/series';
import { State } from '../ui/state';
import { Tile, type TableData } from '../ui/tile';
import { Tip } from '../ui/tip';

@Component({
  selector: 'mw-water',
  imports: [Tile, Tip, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    .week:hover span {
      background: #fff;
    }
    .week span {
      background: var(--water-mark);
      transform-origin: top;
      animation: drip 0.6s cubic-bezier(0.3, 0.9, 0.3, 1) backwards;
    }
    @keyframes drip {
      from {
        transform: scaleY(0);
      }
    }
  `,
  template: `
    <mw-tile title="Agua" tone="water" [note]="farm.plot()?.name ?? 'Toda la finca'" [table]="table()">
      <p class="figure text-5xl">{{ num(total()) }}<span class="ml-1 text-xl">m³</span></p>
      <p class="text-sm font-semibold">regados en las últimas 52 semanas</p>
      @if (total()) {
        <!-- El agua cae: las barras cuelgan de la superficie. -->
        <ol class="mt-3 flex min-h-20 flex-1 gap-px border-t-2 border-current/60" aria-hidden="true">
          @for (w of weeks(); track w.from; let i = $index) {
            <li class="week flex flex-1 items-start" [mwTip]="w.tip">
              <span
                class="w-full rounded-b-[3px]"
                [style.height.%]="w.height"
                [style.animation-delay.ms]="i * 12"
              ></span>
            </li>
          }
        </ol>
        <p class="flex justify-between text-xs" aria-hidden="true">
          <span>{{ shortDate(weeks()[0]!.from) }}</span><span>hoy</span>
        </p>
      } @else {
        <mw-state
          class="mt-3"
          title="Sin riegos este año"
          text="Los riegos de esta parcela aparecerán aquí por semanas."
        />
      }
    </mw-tile>
  `,
})
export class WaterWidget {
  protected readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly shortDate = shortDate;
  private readonly raw = computed(() => waterWeeks(this.farm.activities(), todayIso()));
  protected readonly weeks = computed(() => {
    const max = Math.max(1, ...this.raw().map((w) => w.m3));
    return this.raw().map((w) => ({
      ...w,
      height: (w.m3 / max) * 100,
      tip: `Semana del ${shortDate(w.from)}: ${num(w.m3)} m³`,
    }));
  });
  protected readonly total = computed(() => this.raw().reduce((s, w) => s + w.m3, 0));
  protected readonly table = computed<TableData>(() => ({
    head: ['Semana del', 'm³'],
    rows: this.raw()
      .filter((w) => w.m3)
      .map((w) => [shortDate(w.from), num(w.m3)]),
  }));
}
