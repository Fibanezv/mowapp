import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Layer } from '../art/layer';

/** Pinta un dibujo de `art/`. No recibe el puntero: comprobar miles de plantas sería lento. */
@Component({
  selector: 'g[mwDrawing]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    path {
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
      pointer-events: none;
    }
  `,
  template: `
    @for (l of layers(); track $index) {
      <svg:path
        [attr.d]="l.d"
        [attr.stroke-width]="l.w"
        [style.fill]="l.fill && 'var(--art-' + l.fill + ')'"
        [style.stroke]="l.stroke && 'var(--art-' + l.stroke + ')'"
        [style.opacity]="l.o === 'night' ? 'var(--art-dim)' : l.o"
      />
    }
  `,
})
export class Drawing {
  readonly layers = input.required<Layer[]>({ alias: 'mwDrawing' });
}
