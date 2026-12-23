import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Vacío, error y carga con la misma estructura en toda la aplicación. */
@Component({
  selector: 'mw-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  styles: `
    .row {
      background: linear-gradient(100deg, var(--sunken) 35%, var(--line) 50%, var(--sunken) 65%) 0 0 / 300%
        100%;
      animation: sweep 1.6s linear infinite;
    }
    @keyframes sweep {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: 0 0;
      }
    }
  `,
  template: `
    @if (kind() === 'loading') {
      <div role="status" class="grid gap-2">
        <span class="sr-only">Cargando</span>
        @for (w of [100, 82, 91, 64]; track w) {
          <div class="row rounded-plot h-8" [style.width.%]="w"></div>
        }
      </div>
    } @else {
      <div class="flex flex-col items-start gap-3 py-2" [attr.role]="kind() === 'error' ? 'alert' : null">
        <svg
          width="72"
          height="44"
          viewBox="0 0 72 44"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M2 14L30 3l40 10-8 24-34 5z" stroke-dasharray="4 4" />
          <path d="M14 14l40 9M12 24l36 9" opacity=".5" />
        </svg>
        <div>
          <p class="font-bold">{{ title() }}</p>
          <p class="opacity-80">{{ text() }}</p>
        </div>
        @if (action()) {
          <button class="btn btn-quiet" (click)="act.emit()">{{ action() }}</button>
        }
      </div>
    }
  `,
})
export class State {
  readonly kind = input<'loading' | 'empty' | 'error'>('empty');
  readonly title = input('');
  readonly text = input('');
  readonly action = input('');
  readonly act = output();
}
