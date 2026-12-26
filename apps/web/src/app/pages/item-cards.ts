import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isLow, ITEM_CATEGORY_LABELS, type ItemView } from '@mowapp/shared';
import { quantity } from '../core/format';
import { cardColumns } from '../core/stock';
import { Goods } from '../ui/goods';

/** Artículos con lo que queda de cada uno; primero los que están por debajo del mínimo. */
@Component({
  selector: 'mw-item-cards',
  imports: [Goods, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<ul class="grid gap-4 sm:grid-cols-2" [class]="columns()" [attr.aria-label]="label()">
    @for (c of cards(); track c.item.id) {
      <li class="min-w-0">
        <a
          class="panel group flex h-full flex-col overflow-hidden"
          [routerLink]="['/almacen/articulos', c.item.id]"
        >
          <mw-goods class="border-line h-24 border-b sm:h-28" [item]="c.item" />
          <span class="flex flex-1 items-center gap-3 px-4 py-3">
            <span class="min-w-0 flex-1 leading-snug"
              ><span class="block font-semibold break-words underline-offset-4 group-hover:underline">{{
                c.item.name
              }}</span
              ><span class="block text-sm" [class]="c.low ? 'text-danger font-medium' : 'text-ink-2'">{{
                c.detail
              }}</span></span
            >
            <span class="figure text-xl whitespace-nowrap">{{ c.text }}</span>
          </span>
        </a>
      </li>
    }
  </ul>`,
})
export class ItemCards {
  readonly items = input.required<ItemView[]>();
  readonly label = input.required<string>();
  protected readonly cards = computed(() =>
    this.items()
      .map((item) => ({
        item,
        low: isLow(item),
        text: quantity(item.quantity, item.unit),
        detail: isLow(item)
          ? `Bajo mínimo de ${quantity(item.min, item.unit)}`
          : (item.crop ?? ITEM_CATEGORY_LABELS[item.category]),
      }))
      .sort((a, b) => Number(b.low) - Number(a.low) || a.item.name.localeCompare(b.item.name))
      .slice(0, 8),
  );
  protected readonly columns = computed(() => cardColumns(this.cards().length));
}
