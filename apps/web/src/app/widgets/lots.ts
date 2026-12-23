import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Farm } from '../core/farm';
import { num, quantity, shortDate } from '../core/format';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

/** Cada lote con su origen, a quién se ha vendido y cuánto queda. */
@Component({
  selector: 'mw-lots',
  imports: [RouterLink, State, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Lotes" link="/almacen/lotes">
      @if (farm.lotsFailed()) {
        <mw-state kind="error" title="No se han podido cargar" action="Reintentar" (act)="farm.retryLots()" />
      } @else if (!farm.lots()) {
        <mw-state kind="loading" />
      } @else if (lots().length) {
        <ul class="flex flex-col gap-4">
          @for (l of lots(); track l.id) {
            <li class="border-line [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-4">
              <p class="flex items-baseline justify-between gap-3">
                <a
                  class="font-medium underline-offset-4 hover:underline"
                  [routerLink]="['/almacen/lotes', l.id]"
                  >{{ l.item }} {{ l.lot }}</a
                >
                <span class="whitespace-nowrap tabular-nums"
                  >Quedan {{ num(l.remaining, 3) }} de {{ quantity(l.entered, l.unit) }}</span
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
        <mw-state title="Sin lotes" text="Aquí salen las cosechas guardadas con lote." />
      }
    </mw-tile>
  `,
})
export class LotsWidget {
  protected readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly quantity = quantity;
  protected readonly shortDate = shortDate;
  protected readonly lots = computed(() =>
    (this.farm.lots() ?? []).slice(0, 4).map((l) => ({
      ...l,
      buyers: !l.sales
        ? ''
        : l.sales.length
          ? `Vendido a ${l.sales.map((s) => `${s.customer} (${quantity(s.quantity, l.unit)})`).join(', ')}`
          : 'Sin ventas',
    })),
  );
}
