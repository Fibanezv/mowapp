import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Sky } from '@mowapp/shared';

export const SKY_LABELS: Record<Sky, string> = {
  clear: 'Despejado',
  partly: 'Nubes y claros',
  cloudy: 'Nublado',
  fog: 'Niebla',
  rain: 'Lluvia',
  snow: 'Nieve',
  storm: 'Tormenta',
};

/** El estado del cielo, a color. Quien lo use escribe al lado lo que significa. */
@Component({
  selector: 'mw-sky',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  styles: `
    .sun {
      fill: var(--sun);
      stroke: var(--sun);
    }
    .cloud {
      fill: var(--cloud);
    }
    .drop {
      stroke: var(--water);
    }
    .flake {
      stroke: var(--ink-2);
    }
    path {
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 32 32" fill="none">
    @if (sky() === 'clear' && night()) {
      <path class="sun" d="M26 19A11 11 0 1113 6a9 9 0 0013 13z" />
    } @else if (sky() === 'clear') {
      <circle class="sun" cx="16" cy="16" r="6" />
      <path
        class="sun"
        d="M16 3v3M16 26v3M3 16h3M26 16h3M6.8 6.8l2.100 2.100M23.100 23.100l2.100 2.100M25.200 6.800l-2.100 2.100M8.900 23.100l-2.100 2.100"
      />
    } @else {
      @if (sky() === 'partly') {
        @if (night()) {
          <path class="sun" d="M27 12.500A6.500 6.500 0 1119.500 5a5.300 5.300 0 007.500 7.500z" />
        } @else {
          <circle class="sun" cx="20.500" cy="11" r="5" />
          <path class="sun" d="M20.500 2v1.500M29.500 11H28M27 4.500l-1.100 1.100M14 4.500l1.100 1.100" />
        }
      }
      <path
        class="cloud"
        [attr.transform]="falling() ? 'translate(0 -5)' : null"
        d="M9 27a6 6 0 01-.600-11.970 8 8 0 0115.200 1.100A5.500 5.500 0 0123 27z"
      />
      @switch (sky()) {
        @case ('rain') {
          <path class="drop" d="M11 25.500l-1.200 3.500M17 25.500l-1.200 3.500M23 25.500l-1.200 3.500" />
        }
        @case ('snow') {
          <path
            class="flake"
            d="M10 26v.01M16 26v.01M22 26v.01M13 29.500v.01M19 29.500v.01"
            stroke-width="3"
          />
        }
        @case ('storm') {
          <path class="sun" d="M17 23l-3 4h4l-2.500 3.500" fill="none" style="fill: none" />
        }
        @case ('fog') {
          <path class="flake" d="M6 25.500h20M9 29.500h14" />
        }
      }
    }
  </svg>`,
})
export class SkyIcon {
  readonly sky = input.required<Sky>();
  readonly night = input(false);
  readonly size = input(28);
  protected readonly falling = computed(() => !['partly', 'cloudy'].includes(this.sky()));
}
