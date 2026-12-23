import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { num, shortDate } from '../core/format';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

/** Cada lote con su origen, a quién se ha vendido y cuánto queda. */
@Component({
  selector: 'mw-lots',
  imports: [Tile, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Lotes">
      @if (lots().length) {
        <ul class="flex flex-col gap-4">
          @for (l of lots(); track l.lot) {
            <li class="border-line [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-4">
              <p class="flex items-baseline justify-between gap-3">
                <span class="font-medium">{{ l.item }} {{ l.lot }}</span>
                <span class="whitespace-nowrap tabular-nums"
                  >Quedan {{ num(l.remaining) }} de {{ num(l.entered) }} {{ l.unit }}</span
                >
              </p>
              <p class="text-ink-2 text-sm">
                {{ l.plotName ?? 'Origen sin anotar'
                }}{{ l.harvestedAt ? ', ' + shortDate(l.harvestedAt) : '' }}
              </p>
              <p class="mt-1 text-sm">{{ l.buyers }}</p>
            </li>
          }
        </ul>
      } @else {
        <mw-state title="Sin lotes" text="Esta parcela no tiene cosechas con lote." />
      }
    </mw-tile>
  `,
})
export class LotsWidget {
  private readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly shortDate = shortDate;
  protected readonly lots = computed(() =>
    this.farm
      .lots()
      .slice(0, 4)
      .map((l) => ({
        ...l,
        buyers: !l.sales
          ? ''
          : l.sales.length
            ? `Vendido a ${l.sales.map((s) => `${s.customer} (${num(s.quantity)} ${l.unit})`).join(', ')}`
            : 'Sin ventas',
      })),
  );
}
