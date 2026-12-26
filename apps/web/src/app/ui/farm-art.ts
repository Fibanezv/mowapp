import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FarmDesign } from '@mowapp/shared';
import { farmScene } from '../art/farms';
import { Drawing } from './drawing';

/** Paisaje elegido para una finca. Llena todo el hueco. */
@Component({
  selector: 'mw-farm-art',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden', 'aria-hidden': 'true' },
  template: `<svg
    class="absolute inset-0 h-full w-full"
    viewBox="0 0 160 100"
    preserveAspectRatio="xMidYMid slice"
  >
    <g [mwDrawing]="layers()" />
  </svg>`,
})
export class FarmArt {
  readonly design = input.required<FarmDesign>();
  protected readonly layers = computed(() => farmScene(this.design()));
}
