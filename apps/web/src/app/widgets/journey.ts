import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { cropFamily } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { num, shortDate } from '../core/format';
import { flow } from '../core/series';
import { CropSwatch } from '../ui/crop';
import { State } from '../ui/state';
import { Tile, type TableData } from '../ui/tile';
import { Tip } from '../ui/tip';

/** De la parcela al cliente: a dónde ha ido cada lote. */
@Component({
  selector: 'mw-journey',
  imports: [Tile, Tip, State, CropSwatch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    .ribbon {
      fill: var(--crop);
      fill-opacity: 0.32;
      transition: fill-opacity 0.15s;
    }
    .ribbon.stock {
      fill: var(--ink-2);
      fill-opacity: 0.18;
    }
    .ribbon:hover {
      fill-opacity: 0.6;
    }
    .flow {
      animation: pour 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @keyframes pour {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
  `,
  template: `
    <mw-tile title="Recorrido del lote" note="De la parcela al cliente" [table]="table()">
      @if (lot(); as l) {
        <div class="mb-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Elegir lote">
          @for (o of farm.lots(); track o.lot) {
            <button
              class="rounded-plot min-h-11 shrink-0 px-3 text-sm font-bold"
              [class]="o.lot === l.lot ? 'bg-primary text-on-primary' : 'bg-sunken'"
              [attr.aria-pressed]="o.lot === l.lot"
              (click)="code.set(o.lot)"
            >
              {{ o.lot }}
            </button>
          }
        </div>
        @for (key of [l.lot]; track key) {
          <div
            class="flow grid min-h-40 flex-1 grid-cols-[6.5rem_1fr_9rem]"
            [style.--crop]="'var(--c-' + family() + ')'"
          >
            <div class="rounded-plot relative overflow-hidden">
              <mw-crop-swatch class="absolute inset-0 h-full w-full" [family]="family()" [span]="26" />
              <div class="absolute inset-x-1.5 bottom-1.5 rounded-[2px] bg-[#14201b] p-2 text-white">
                <p class="figure text-2xl">
                  {{ num(l.entered) }} <span class="text-sm">{{ l.unit }}</span>
                </p>
                <p class="mt-1 text-sm leading-tight font-semibold">
                  {{ l.plotName ?? 'Origen sin anotar' }}
                </p>
                <p class="text-xs">{{ l.harvestedAt ? shortDate(l.harvestedAt) : '' }}</p>
              </div>
            </div>
            <svg class="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              @for (p of parts(); track $index) {
                <path
                  class="ribbon"
                  [class.stock]="p.kind === 'stock'"
                  [attr.d]="p.ribbon"
                  [mwTip]="tip(p)"
                />
              }
            </svg>
            <ul class="relative">
              @for (p of parts(); track $index) {
                <li
                  class="absolute inset-x-0 flex flex-col justify-center overflow-hidden border-l-4 pl-2 leading-tight"
                  [style.top.%]="p.top"
                  [style.height.%]="p.height"
                  [style.border-color]="p.kind === 'stock' ? 'var(--ink-2)' : 'var(--crop)'"
                >
                  <span class="truncate text-sm font-semibold">{{ p.label }}</span>
                  <span class="text-ink-2 text-sm tabular-nums">{{ num(p.quantity) }} {{ l.unit }}</span>
                </li>
              }
            </ul>
          </div>
        }
      } @else {
        <mw-state
          title="Sin lotes"
          text="Las cosechas con lote de esta parcela aparecerán aquí con su destino."
        />
      }
    </mw-tile>
  `,
})
export class JourneyWidget {
  protected readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly shortDate = shortDate;
  /** Empieza por el lote con más ventas y se reajusta al cambiar de parcela. */
  protected readonly code = linkedSignal(
    () => [...this.farm.lots()].sort((a, b) => b.sales.length - a.sales.length)[0]?.lot ?? null,
  );
  protected readonly lot = computed(() => this.farm.lots().find((l) => l.lot === this.code()) ?? null);
  protected readonly parts = computed(() => {
    const lot = this.lot();
    return lot ? flow(lot) : [];
  });
  protected readonly family = computed(() =>
    cropFamily(this.farm.plots().find((p) => p.id === this.lot()?.plotId)?.crop),
  );
  protected readonly table = computed<TableData>(() => ({
    head: ['Lote', 'Destino', 'Cantidad', 'Fecha'],
    rows: this.farm
      .lots()
      .flatMap((l) =>
        flow(l).map((p) => [l.lot, p.label, `${num(p.quantity)} ${l.unit}`, p.detail && shortDate(p.detail)]),
      ),
  }));

  protected tip(p: { label: string; detail: string; quantity: number }) {
    return `${p.label}: ${num(p.quantity)} ${this.lot()?.unit}${p.detail ? `\n${shortDate(p.detail)}` : ''}`;
  }
}
