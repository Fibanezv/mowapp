import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { field } from '../art/field';
import type { PlotShape } from '../core/series';
import { Drawing } from './drawing';

/** Parcela en planta, con sus hileras, árboles o bancales dentro del contorno real. */
@Component({
  selector: 'g[mwPlot]',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg:g [mwDrawing]="layers()" />`,
})
export class PlotDrawing {
  readonly shape = input.required<PlotShape>({ alias: 'mwPlot' });
  /** Agranda las plantas cuando el dibujo es pequeño. */
  readonly scale = input(1);
  protected readonly layers = computed(() => {
    const { corners, family, angle } = this.shape();
    return field(corners, family, angle, this.scale());
  });
}

/** La misma parcela suelta, encajada en el hueco disponible. */
@Component({
  selector: 'mw-plot-plan',
  imports: [Drawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0', 'aria-hidden': 'true' },
  template: `<svg class="h-full w-full" [attr.viewBox]="view().box">
    <g [mwDrawing]="view().layers" />
  </svg>`,
})
export class PlotPlan {
  readonly shape = input.required<PlotShape>();
  readonly scale = input(1);
  /** Todas se llevan al mismo tamaño: una parcela pequeña se ve con el mismo detalle que una grande. */
  protected readonly view = computed(() => {
    const { corners, family, angle } = this.shape();
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
    const k = 24 / (Math.sqrt(width * height) || 1);
    const placed = corners.map(([x, y]): [number, number] => [(x - left) * k, (y - top) * k]);
    return {
      box: `-0.5 -0.5 ${width * k + 1} ${height * k + 1}`,
      layers: field(placed, family, angle, this.scale()),
    };
  });
}
