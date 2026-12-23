import { ChangeDetectionStrategy, Component } from '@angular/core';
import { farmland } from '../art/scenes';
import { Drawing } from './drawing';

/** Finca inventada, con los mismos dibujos que el plano de la aplicación. */
@Component({
  selector: 'mw-entry-plan',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden', 'aria-hidden': 'true' },
  template: `<svg
    viewBox="0 0 100 140"
    preserveAspectRatio="xMidYMid slice"
    class="absolute inset-0 h-full w-full"
  >
    <g [mwDrawing]="layers" />
  </svg>`,
})
export class EntryPlan {
  protected readonly layers = farmland();
}
