import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { scene, type SceneName } from '../art/scenes';
import { Drawing } from './drawing';

/** Ilustración para una sección que todavía no tiene nada. Va dentro de `mw-state`. */
@Component({
  selector: 'mw-scene',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block w-full', '[class.max-w-2xl]': '!fill()', 'aria-hidden': 'true' },
  template: `<svg
    [class]="fill() ? 'absolute inset-0 h-full w-full' : 'block w-full'"
    [attr.viewBox]="fill() ? '36 24 84 44' : '0 0 160 100'"
    preserveAspectRatio="xMidYMid slice"
  >
    <g [mwDrawing]="layers()" />
  </svg>`,
})
export class Scene {
  readonly name = input.required<SceneName>();
  /** Llena todo el hueco, para las tarjetas. */
  readonly fill = input(false, { transform: booleanAttribute });
  protected readonly layers = computed(() => scene(this.name()));
}
