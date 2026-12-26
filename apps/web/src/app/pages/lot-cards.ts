import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LotView } from '@mowapp/shared';
import { expiry, longDate, quantity } from '../core/format';
import { cardColumns } from '../core/stock';
import { Goods } from '../ui/goods';

/** Lotes con lo que queda de cada uno, de dónde vienen y cuándo caducan. */
@Component({
  selector: 'mw-lot-cards',
  imports: [Goods, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<ul class="grid gap-4" [class]="columns()" [attr.aria-label]="label()">
    @for (c of cards(); track c.lot.id) {
      <li class="min-w-0">
        <a
          class="panel group flex h-full flex-col overflow-hidden"
          [routerLink]="['/almacen/lotes', c.lot.id]"
        >
          <mw-goods class="border-line h-24 border-b sm:h-28" [item]="c.good" />
          <span class="flex flex-1 items-center gap-3 px-4 py-3">
            <span class="min-w-0 flex-1 leading-snug"
              ><span class="block font-semibold break-words underline-offset-4 group-hover:underline">{{
                c.lot.code
              }}</span
              ><span class="text-ink-2 block text-sm">{{ c.from }}</span>
              @if (c.expiry; as e) {
                <span class="block text-sm" [class]="e.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                  e.text
                }}</span>
              }
            </span>
            <span class="text-right whitespace-nowrap"
              ><span class="figure block text-xl">{{ c.left }}</span
              ><span class="text-ink-2 text-sm">de {{ c.entered }}</span></span
            >
          </span>
        </a>
      </li>
    }
  </ul>`,
})
export class LotCards {
  readonly lots = input.required<LotView[]>();
  readonly label = input.required<string>();
  /** Uno solo, a todo el ancho de su hueco. */
  readonly alone = input(false);
  protected readonly columns = computed(() =>
    this.alone() ? 'sm:grid-cols-1' : `sm:grid-cols-2 ${cardColumns(this.cards().length)}`,
  );
  protected readonly cards = computed(() =>
    this.lots()
      .slice(0, 8)
      .map((lot) => ({
        lot,
        good: { ...lot, name: lot.item },
        from: `${lot.item}, ${
          [...new Set(lot.origins.map((o) => o.plotName))].join(', ') || `desde el ${longDate(lot.createdAt)}`
        }`,
        expiry: lot.expiresAt ? expiry(lot.expiresAt) : null,
        left: quantity(lot.quantity, lot.unit),
        entered: quantity(lot.entered, lot.unit),
      })),
  );
}
