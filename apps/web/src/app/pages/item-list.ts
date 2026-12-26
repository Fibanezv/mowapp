import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isLow, type ItemView } from '@mowapp/shared';
import { quantity } from '../core/format';
import { Goods } from '../ui/goods';

/** Lo que hay de cada artículo, en una lista corta. */
@Component({
  selector: 'mw-item-list',
  imports: [Goods, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `<ul>
    @for (r of rows(); track r.item.id) {
      <li class="border-line border-t">
        <a
          class="group flex min-h-14 items-center gap-3 py-2"
          [routerLink]="['/almacen/articulos', r.item.id]"
        >
          <mw-goods class="rounded-plot size-10 shrink-0" close [item]="r.item" />
          <span class="min-w-0 flex-1 leading-snug"
            ><span class="block font-medium break-words underline-offset-4 group-hover:underline">{{
              r.item.name
            }}</span>
            @if (r.detail) {
              <span class="block text-sm" [class]="r.low ? 'text-danger font-medium' : 'text-ink-2'">{{
                r.detail
              }}</span>
            }
          </span>
          <span class="font-medium whitespace-nowrap tabular-nums">{{ r.text }}</span>
        </a>
      </li>
    }
  </ul>`,
})
export class ItemList {
  readonly items = input.required<ItemView[]>();
  protected readonly rows = computed(() =>
    this.items().map((item) => {
      const low = isLow(item);
      return {
        item,
        low,
        text: quantity(item.quantity, item.unit),
        detail: [
          low ? `Por debajo del mínimo de ${quantity(item.min, item.unit)}` : (item.crop ?? ''),
          item.reserved ? `${quantity(item.reserved, item.unit)} en pedidos` : '',
        ]
          .filter(Boolean)
          .join(', '),
      };
    }),
  );
}
