import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isLow } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { quantity } from '../core/format';
import { CATEGORY_ICONS, Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

/** Existencias. La barra llega al final con tres veces el mínimo y la marca señala ese mínimo. */
@Component({
  selector: 'mw-stock',
  imports: [Icon, RouterLink, State, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Almacén" link="/almacen" [note]="note()">
      <ul class="flex flex-1 flex-col justify-between gap-3">
        @for (s of rows().slice(0, 6); track s.id) {
          <li>
            <p class="flex items-center gap-2.5">
              <mw-icon class="text-ink-2" [name]="icons[s.category]" [size]="18" />
              <a
                class="min-w-0 flex-1 font-medium underline-offset-4 hover:underline"
                [routerLink]="['/almacen/articulos', s.id]"
                >{{ s.name }}</a
              >
              <span class="whitespace-nowrap tabular-nums">{{ quantity(s.quantity, s.unit) }}</span>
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
                  ? (s.low ? 'Por debajo del mínimo: ' : 'Mínimo: ') + quantity(s.min, s.unit)
                  : 'Sin mínimo'
              }}
            </p>
          </li>
        } @empty {
          <li><mw-state title="Sin artículos" text="Se añaden en la sección Almacén." /></li>
        }
      </ul>
      @if (rows().length > 6) {
        <a
          class="mt-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
          routerLink="/almacen"
          >Ver los {{ rows().length }} artículos</a
        >
      }
    </mw-tile>
  `,
})
export class StockWidget {
  private readonly farm = inject(Farm);
  protected readonly icons = CATEGORY_ICONS;
  protected readonly quantity = quantity;
  protected readonly rows = computed(() =>
    (this.farm.data()?.stock ?? [])
      .map((s) => ({
        ...s,
        low: isLow(s),
        level: Math.min(100, (s.quantity / (s.min * 3 || 1)) * 100),
      }))
      .sort((a, b) => Number(b.low) - Number(a.low)),
  );
  protected readonly note = computed(() => {
    const low = this.rows().filter((s) => s.low).length;
    return [this.farm.scoped() && 'Toda la empresa', low && `${low} bajo mínimo`].filter(Boolean).join('. ');
  });
}
