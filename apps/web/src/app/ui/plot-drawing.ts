import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { planting } from '../core/planting';
import type { PlotShape } from '../core/series';

/** Parcela en planta, con sus hileras, árboles o bancales dentro del contorno real. */
@Component({
  selector: 'g[mwPlot]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    path {
      fill: none;
      stroke-linecap: round;
    }
  `,
  template: `
    <svg:polygon [attr.points]="shape().points" [style.fill]="'var(--soil-' + shape().family + ')'" />
    @if (shape().plot.crop) {
      <svg:g [attr.transform]="plan().transform" [style.stroke]="color()">
        @switch (shape().family) {
          @case ('trufa') {
            <svg:path
              [attr.d]="all()"
              stroke="var(--shade)"
              stroke-opacity=".28"
              [attr.stroke-width]="0.95 * scale()"
              transform="translate(.16 .2)"
              style="stroke: var(--shade)"
            />
            <svg:path [attr.d]="plan().trees[0]" [attr.stroke-width]="0.95 * scale()" />
            <svg:path [attr.d]="plan().trees[1]" [attr.stroke-width]="0.72 * scale()" />
          }
          @case ('almendro') {
            <svg:path
              [attr.d]="all()"
              stroke-opacity=".24"
              [attr.stroke-width]="1.15 * scale()"
              transform="translate(.18 .22)"
              style="stroke: var(--shade)"
            />
            <svg:path [attr.d]="plan().trees[0]" [attr.stroke-width]="1.15 * scale()" />
            <svg:path [attr.d]="plan().trees[1]" [attr.stroke-width]="0.88 * scale()" />
          }
          @case ('vina') {
            <svg:path
              [attr.d]="plan().rows"
              [attr.stroke-width]="0.3 * scale()"
              [attr.stroke-dasharray]="0.28 * scale() + ' ' + 0.36 * scale()"
            />
          }
          @case ('lavanda') {
            <svg:path [attr.d]="plan().rows" [attr.stroke-width]="0.5 * scale()" />
          }
          @case ('cereal') {
            <svg:path [attr.d]="plan().rows" [attr.stroke-width]="0.14 * scale()" stroke-opacity=".55" />
            <svg:path [attr.d]="plan().tracks" [attr.stroke-width]="0.34 * scale()" stroke-opacity=".9" />
          }
          @default {
            @for (b of plan().beds; track $index) {
              <svg:rect
                [attr.x]="b.x"
                [attr.y]="b.y"
                [attr.width]="b.w"
                [attr.height]="b.h"
                rx=".15"
                stroke="none"
                [style.stroke]="'none'"
                [style.fill]="color()"
                [attr.fill-opacity]="[0.95, 0.6, 0.8, 0.4][$index % 4]"
              />
            }
          }
        }
      </svg:g>
    }
    <svg:polygon
      [attr.points]="shape().points"
      fill="none"
      stroke="var(--edge)"
      stroke-opacity=".7"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
      stroke-linejoin="round"
    />
  `,
})
export class PlotDrawing {
  readonly shape = input.required<PlotShape>({ alias: 'mwPlot' });
  readonly scale = input(1);
  protected readonly plan = computed(() => {
    const s = this.shape();
    return planting(s.corners, s.family, s.angle, this.scale());
  });
  protected readonly all = computed(() => this.plan().trees.join(''));
  protected readonly color = computed(() => `var(--plant-${this.shape().family})`);
}

/** La misma parcela suelta, encajada en el hueco disponible. */
@Component({
  selector: 'mw-plot-plan',
  imports: [PlotDrawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0', 'aria-hidden': 'true' },
  template: `<svg class="h-full w-full" [attr.viewBox]="box()">
    <g [mwPlot]="shape()" [scale]="scale()" />
  </svg>`,
})
export class PlotPlan {
  readonly shape = input.required<PlotShape>();
  readonly scale = input(1);
  protected readonly box = computed(() => {
    const xs = this.shape().corners.map((p) => p[0]);
    const ys = this.shape().corners.map((p) => p[1]);
    const x = Math.min(...xs) - 0.6;
    const y = Math.min(...ys) - 0.6;
    return `${x} ${y} ${Math.max(...xs) - x + 0.6} ${Math.max(...ys) - y + 0.6}`;
  });
}
