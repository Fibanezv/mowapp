import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LandDesign } from '@mowapp/shared';
import type { Good } from '../art/goods';
import type { PlotShape } from '../core/series';
import type { Site } from '../core/sites';
import { CropTexture } from './crop-texture';
import { FarmArt } from './farm-art';
import { Goods } from './goods';
import { Initials } from './initials';
import { PlotDrawing, PlotPlan } from './plot-drawing';

/** Lo que se dibuja de cada elemento. Vacío, sus iniciales. */
export interface ListArt {
  goods?: Good[];
  /** Nombres de cultivos; `null`, tierra sin sembrar. */
  crops?: (string | null)[];
  /** Terreno elegido a mano, en lugar de los cultivos. */
  land?: LandDesign | null;
  site?: Site;
  plot?: PlotShape | null;
}

/** El dibujo de un elemento en un listado: en la tarjeta, a todo el ancho; en la fila, en miniatura. */
@Component({
  selector: 'mw-list-art',
  imports: [CropTexture, FarmArt, Goods, Initials, PlotDrawing, PlotPlan],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-stretch overflow-hidden bg-(--land)', 'aria-hidden': 'true' },
  template: `
    @if (goods().length) {
      @for (g of goods(); track $index) {
        <mw-goods class="min-w-0 flex-1" [close]="small()" [item]="g" />
      }
    } @else if (art().land; as land) {
      <mw-crop-texture class="min-w-0 flex-1" [wide]="!small()" [crop]="null" [design]="land" />
    } @else if (crops().length) {
      @for (c of crops(); track $index) {
        <mw-crop-texture class="min-w-0 flex-1" [wide]="!small() && crops().length === 1" [crop]="c" />
      }
    } @else if (art().site?.design; as design) {
      <mw-farm-art class="min-w-0 flex-1" [design]="design" />
    } @else if (art().site?.scene?.shapes?.length) {
      <svg
        class="h-full w-full"
        [class]="small() ? 'p-1' : 'p-3'"
        [attr.viewBox]="'-1 -1 102 ' + (art().site!.scene.height + 2)"
      >
        @for (shape of art().site!.scene.shapes; track shape.plot.id) {
          <g [mwPlot]="shape" [scale]="1.4" />
        }
      </svg>
    } @else if (art().plot; as shape) {
      <mw-plot-plan class="h-full w-full" [class]="small() ? 'p-1' : 'p-3'" [shape]="shape" />
    } @else {
      <span class="grid flex-1 place-items-center"
        ><mw-initials
          class="border-line bg-surface! text-ink! rounded-full border"
          [class]="small() ? 'size-9 text-sm' : 'size-16 text-xl'"
          [name]="name()"
      /></span>
    }
  `,
})
export class ListArtwork {
  readonly art = input.required<ListArt>();
  readonly name = input.required<string>();
  readonly small = input(false, { transform: booleanAttribute });
  private readonly some = <T>(all: T[] | undefined) => (all ?? []).slice(0, this.small() ? 1 : 4);
  protected readonly goods = computed(() => this.some(this.art().goods));
  protected readonly crops = computed(() => this.some(this.art().crops));
}
