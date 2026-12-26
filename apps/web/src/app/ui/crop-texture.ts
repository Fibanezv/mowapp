import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { LandDesign } from '@mowapp/shared';
import { field } from '../art/field';
import { Crops } from '../core/crops';
import { Drawing } from './drawing';

/** Un cultivo visto desde arriba, sin lindes: llena todo el hueco. */
@Component({
  selector: 'mw-crop-texture',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-hidden', 'aria-hidden': 'true' },
  template: `<svg
    class="block h-full w-full"
    [attr.viewBox]="wide() ? '-12 4 56 24' : '4 4 24 24'"
    preserveAspectRatio="xMidYMid slice"
  >
    <g [mwDrawing]="layers()" />
  </svg>`,
})
export class CropTexture {
  /** Nombre del cultivo; `null`, tierra sin sembrar. */
  readonly crop = input.required<string | null>();
  /** Lo elegido a mano, por delante del cultivo. */
  readonly design = input<LandDesign | null>(null);
  private readonly crops = inject(Crops);
  readonly scale = input(1.6);
  /** Para franjas alargadas: abarca más terreno. */
  readonly wide = input(false, { transform: booleanAttribute });
  protected readonly layers = computed(() =>
    field(
      [
        [-14, -14],
        [46, -14],
        [46, 46],
        [-14, 46],
      ],
      this.design() ?? this.crops.coverOf(this.crop()),
      -12,
      this.scale(),
    ),
  );
}
