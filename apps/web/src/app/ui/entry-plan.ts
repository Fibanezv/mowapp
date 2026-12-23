import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { PlotView, Position } from '@mowapp/shared';
import { aerial } from '../core/series';
import { PlotDrawing } from './plot-drawing';

/** Parcelas inventadas, con el mismo dibujo que el plano de la aplicación. */
const FIELDS: [string, Position[]][] = [
  [
    'Olivo',
    [
      [0, 0],
      [58, 0],
      [52, 40],
      [0, 34],
    ],
  ],
  [
    'Trigo',
    [
      [62, 0],
      [100, 0],
      [100, 52],
      [56, 41],
    ],
  ],
  [
    'Viña',
    [
      [0, 38],
      [51, 44],
      [44, 92],
      [0, 80],
    ],
  ],
  [
    'Almendro',
    [
      [55, 45],
      [100, 56],
      [100, 98],
      [48, 92],
    ],
  ],
  [
    'Hortícolas',
    [
      [0, 84],
      [43, 96],
      [38, 140],
      [0, 140],
    ],
  ],
  [
    'Cebada',
    [
      [47, 96],
      [100, 102],
      [100, 140],
      [42, 140],
    ],
  ],
];
const plots = FIELDS.map(([crop, corners], i): PlotView => {
  const ring = corners.map(([x, y]): Position => [x / 1000, -y / 1000]);
  return {
    id: String(i),
    name: '',
    kind: '',
    crop,
    variety: null,
    plantedAt: null,
    areaHa: null,
    location: null,
    center: null,
    ring: [...ring, ring[0]!],
  };
});

@Component({
  selector: 'mw-entry-plan',
  imports: [PlotDrawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden', style: 'background: var(--land)', 'aria-hidden': 'true' },
  template: `<svg
    viewBox="2 2 96 136"
    preserveAspectRatio="xMidYMid slice"
    class="absolute inset-0 h-full w-full opacity-60"
  >
    @for (s of shapes; track s.plot.id) {
      <g [mwPlot]="s" />
    }
  </svg>`,
})
export class EntryPlan {
  protected readonly shapes = aerial(plots).shapes;
}
