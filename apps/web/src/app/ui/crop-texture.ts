import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cropFamily } from '@mowapp/shared';
import { field } from '../art/field';
import { Drawing } from './drawing';

/** Un cultivo visto desde arriba, sin lindes: llena todo el hueco. */
@Component({
  selector: 'mw-crop-texture',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-hidden', 'aria-hidden': 'true' },
  template: `<svg class="block h-full w-full" viewBox="4 4 24 24" preserveAspectRatio="xMidYMid slice">
    <g [mwDrawing]="layers()" />
  </svg>`,
})
export class CropTexture {
  /** Nombre del cultivo; `null`, tierra sin sembrar. */
  readonly crop = input.required<string | null>();
  readonly scale = input(1.6);
  protected readonly layers = computed(() =>
    field(
      [
        [-14, -14],
        [46, -14],
        [46, 46],
        [-14, 46],
      ],
      cropFamily(this.crop()),
      -12,
      this.scale(),
    ),
  );
}
