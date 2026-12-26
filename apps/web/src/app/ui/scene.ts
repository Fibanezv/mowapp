import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { scene, type SceneName } from '../art/scenes';
import { Drawing } from './drawing';

/** Ilustración para una sección que todavía no tiene nada. Va dentro de `mw-state`. */
@Component({
  selector: 'mw-scene',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full max-w-2xl', 'aria-hidden': 'true' },
  template: `<svg class="block w-full" viewBox="0 0 160 100"><g [mwDrawing]="layers()" /></svg>`,
})
export class Scene {
  readonly name = input.required<SceneName>();
  protected readonly layers = computed(() => scene(this.name()));
}
