import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Símbolo de Mowapp: cuatro parcelas cuyos caminos dibujan una M. Es el mismo de `public/icon.svg`. */
@Component({
  selector: 'mw-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  styles: `
    :host {
      --field: #2c5a41;
      --strip: #7d9a5c;
      --crop: #cba94e;
    }
    :host-context([data-theme='dark']) {
      --field: #93c5a6;
      --strip: #5f8a6c;
      --crop: #d8bb68;
    }
    path {
      stroke-width: 1.6px;
      stroke-linejoin: round;
    }
    .field {
      fill: var(--field);
      stroke: var(--field);
    }
    .strip {
      fill: var(--strip);
      stroke: var(--strip);
    }
    .crop {
      fill: var(--crop);
      stroke: var(--crop);
    }
  `,
  template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 32 32">
    <path class="strip" d="M3.3 5.8L5.2 5.6V28L2.7 28.1zM27.3 3.3L28.7 3.2 29.7 26.8 27.3 26.9z" />
    <path class="crop" d="M10.6 5L22.3 3.7 16.3 14.5z" />
    <path class="field" d="M8.7 9.5L16.3 21.5 23.8 8.3V27.1L8.7 27.9z" />
  </svg>`,
})
export class Mark {
  readonly size = input(28);
}
