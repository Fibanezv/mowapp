import type { OrderStatus, PurchaseStatus } from '@mowapp/shared';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * En qué punto está algo. `idle`: sin empezar; `wait`: falta un paso; `ok`: terminado; `warn`: pide atención;
 * `off`: anulado.
 */
export type Tone = 'idle' | 'wait' | 'ok' | 'warn' | 'off';

export const ORDER_TONES: Record<OrderStatus, Tone> = {
  draft: 'idle',
  confirmed: 'wait',
  delivered: 'ok',
  cancelled: 'off',
};
export const PURCHASE_TONES: Record<PurchaseStatus, Tone> = { pending: 'wait', received: 'ok' };

/** Un estado con su color. El texto lo dice siempre: el color solo ayuda a encontrarlo. */
@Component({
  selector: 'mw-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block rounded-[6px] px-2 py-0.5 text-sm font-medium', '[class]': 'tone()' },
  styles: `
    :host(.idle) {
      background: var(--sunken);
      box-shadow: inset 0 0 0 1px var(--line);
    }
    :host(.wait) {
      background: var(--sand);
      color: var(--on-sand);
    }
    :host(.ok) {
      background: var(--accent);
      color: var(--on-accent);
    }
    :host(.warn) {
      background: color-mix(in oklab, var(--danger) 13%, var(--surface));
      color: var(--danger);
    }
    :host(.off) {
      background: var(--sunken);
      color: var(--ink-2);
      text-decoration: line-through;
    }
  `,
  template: '<ng-content />',
})
export class Tag {
  readonly tone = input<Tone>('idle');
}
