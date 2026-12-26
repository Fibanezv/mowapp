import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Farm } from '../core/farm';
import { CropTexture } from '../ui/crop-texture';

/** Cultivos dibujados en una franja, cada uno con el ancho de lo que ocupa. */
@Component({
  selector: 'mw-crop-strip',
  imports: [CropTexture],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex h-14 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
      @for (c of crops(); track c.name) {
        <mw-crop-texture
          class="min-w-2 basis-0"
          wide
          [style.flex-grow]="c.areaHa || 0.1"
          [crop]="c.crop"
          [scale]="1.8"
        />
      }
    </div>
    <ul class="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      @for (c of crops(); track c.name) {
        <li class="flex items-center gap-2">
          <mw-crop-texture class="size-5 shrink-0 rounded-[4px]" [crop]="c.crop" [scale]="3.5" />
          <span
            >{{ c.name }}
            <span class="text-ink-2 tabular-nums">{{ c.areaHa ? farm.area(c.areaHa) : '' }}</span></span
          >
        </li>
      }
    </ul>
  `,
})
export class CropStrip {
  /** `crop` a `null`: tierra sin sembrar. */
  readonly crops = input.required<{ name: string; crop: string | null; areaHa: number }[]>();
  protected readonly farm = inject(Farm);
}
