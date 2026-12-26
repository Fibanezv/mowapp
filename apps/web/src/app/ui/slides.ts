import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';

/** Varias caras en el mismo recuadro: se pasa deslizando o con su nombre. Cada hijo es una cara. */
@Component({
  selector: 'mw-slides',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col' },
  styles: `
    .track {
      scrollbar-width: none;
    }
    .track > ::ng-deep * {
      flex: 0 0 100%;
      min-width: 0;
      scroll-snap-align: start;
    }
  `,
  template: `
    <div class="border-line flex gap-5 border-b px-5" role="group" [attr.aria-label]="label()">
      @for (name of names(); track name; let i = $index) {
        <button
          class="-mb-px min-h-11 border-b-2 font-semibold"
          [class]="i === shown() ? 'border-primary' : 'text-ink-2 border-transparent'"
          [attr.aria-pressed]="i === shown()"
          (click)="go(i)"
        >
          {{ name }}
        </button>
      }
    </div>
    <div #track class="track relative flex flex-1 snap-x snap-mandatory overflow-x-auto" (scroll)="read()">
      <ng-content />
    </div>
  `,
})
export class Slides {
  readonly label = input.required<string>();
  /** Nombre de cada cara, en su orden. */
  readonly names = input.required<string[]>();
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  protected readonly shown = signal(0);

  constructor() {
    // Lo que queda fuera no se puede alcanzar con el teclado ni con el lector de pantalla.
    afterRenderEffect(() => {
      const shown = this.shown();
      [...this.track().nativeElement.children].forEach((c, i) => c.toggleAttribute('inert', i !== shown));
    });
  }
  protected read() {
    const { scrollLeft, clientWidth } = this.track().nativeElement;
    if (clientWidth) this.shown.set(Math.round(scrollLeft / clientWidth));
  }
  protected go(i: number) {
    const track = this.track().nativeElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: i * track.clientWidth, behavior: calm ? 'auto' : 'smooth' });
  }
}
