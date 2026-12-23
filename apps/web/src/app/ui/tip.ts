import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  inject,
  Injectable,
  input,
  signal,
} from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Tips {
  readonly current = signal<{ text: string; x: number; y: number } | null>(null);
}

/** Detalle al pasar el puntero o al enfocar con el teclado. */
@Directive({
  selector: '[mwTip]',
  host: {
    '(pointerenter)': 'move($event)',
    '(pointermove)': 'move($event)',
    '(pointerleave)': 'hide()',
    '(focus)': 'focus($event)',
    '(blur)': 'hide()',
  },
})
export class Tip {
  readonly text = input.required<string>({ alias: 'mwTip' });
  private readonly tips = inject(Tips);

  protected move(e: PointerEvent) {
    this.tips.current.set({ text: this.text(), x: e.clientX, y: e.clientY });
  }
  protected focus(e: FocusEvent) {
    const box = (e.target as Element).getBoundingClientRect();
    this.tips.current.set({ text: this.text(), x: box.x + box.width / 2, y: box.y + 8 });
  }
  protected hide() {
    this.tips.current.set(null);
  }
}

@Component({
  selector: 'mw-tip-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (tips.current(); as t) {
    <div
      class="bg-ink text-surface rounded-plot pointer-events-none fixed z-[1200] max-w-60 px-3 py-2 text-sm font-semibold whitespace-pre-line"
      [style.left.px]="t.x"
      [style.top.px]="t.y"
      [style.transform]="
        'translate(' + (t.x > width() - 150 ? '-100%' : t.x < 150 ? '0' : '-50%') + ', calc(-100% - 12px))'
      "
    >
      {{ t.text }}
    </div>
  }`,
})
export class TipOutlet {
  protected readonly tips = inject(Tips);
  protected width() {
    return window.innerWidth;
  }
}
