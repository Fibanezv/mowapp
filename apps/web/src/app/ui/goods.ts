import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Good, goods } from '../art/goods';
import { Drawing } from './drawing';

/** Un artículo del almacén visto desde arriba. Dice qué es, no cuánto hay: la cantidad va escrita al lado. */
@Component({
  selector: 'mw-goods',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden', 'aria-hidden': 'true' },
  template: `<svg
    class="absolute inset-0 h-full w-full"
    [attr.viewBox]="close() ? '58 28 44 44' : '0 0 160 100'"
    preserveAspectRatio="xMidYMid slice"
  >
    <g [mwDrawing]="layers()" />
  </svg>`,
})
export class Goods {
  readonly item = input.required<Good>();
  /** Para miniaturas: solo la pieza del centro. */
  readonly close = input(false, { transform: booleanAttribute });
  protected readonly layers = computed(() => goods(this.item()));
}
