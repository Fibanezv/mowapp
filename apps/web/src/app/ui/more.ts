import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Icon, type IconName } from './icon';

export interface Action {
  label: string;
  icon: IconName;
  run: () => unknown;
  disabled?: boolean;
}

/** Botón «…» con lo que se puede hacer con una ficha o una fila, para no llenarla de botones. */
@Component({
  selector: 'mw-more',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative -my-2 inline-block align-middle',
    '(document:pointerdown)': 'outside($event)',
    '(document:scroll)': 'open.set(null)',
    '(keydown.escape)': 'close()',
    '(focusout)': 'left($event)',
  },
  template: `
    <button
      class="hover:bg-sunken rounded-plot grid size-11 place-items-center"
      [attr.aria-expanded]="!!open()"
      [attr.aria-label]="'Acciones de ' + name()"
      (click)="toggle($event)"
    >
      <mw-icon name="more" />
    </button>
    @if (open(); as at) {
      <!-- Por encima de todo: dentro de una tabla, el borde lo cortaría. -->
      <ul
        #menu
        popover="manual"
        class="panel text-ink fixed inset-auto m-0 w-56 p-1.5 text-left shadow-lg"
        [style.top.px]="at.top"
        [style.bottom.px]="at.bottom"
        [style.right.px]="at.right"
      >
        @for (a of actions(); track a.label) {
          <li>
            <button
              class="rounded-plot hover:bg-sunken flex min-h-11 w-full items-center gap-3 px-2.5 disabled:opacity-45"
              [disabled]="a.disabled"
              (click)="open.set(null); a.run()"
            >
              <mw-icon [name]="a.icon" [size]="18" />{{ a.label }}
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class More {
  /** De quién son las acciones, para lectores de pantalla. */
  readonly name = input.required<string>();
  readonly actions = input.required<Action[]>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal<{ top: number | null; bottom: number | null; right: number } | null>(null);

  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
  constructor() {
    afterRenderEffect(() => {
      const menu = this.menu()?.nativeElement;
      if (menu && !menu.matches(':popover-open')) menu.showPopover();
    });
  }

  protected toggle(event: Event) {
    if (this.open()) return this.open.set(null);
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const height = this.actions().length * 44 + 14;
    // Si debajo no cabe, sale hacia arriba. En el móvil se cuenta la barra de abajo.
    const up = box.bottom + height > window.innerHeight - 72;
    const right = document.documentElement.clientWidth - box.right;
    this.open.set({
      top: up ? null : box.bottom + 4,
      bottom: up ? window.innerHeight - box.top + 4 : null,
      right,
    });
  }
  protected close() {
    if (!this.open()) return;
    this.open.set(null);
    this.host.nativeElement.querySelector('button')?.focus();
  }
  private inside(target: EventTarget | null) {
    return target instanceof Node && this.host.nativeElement.contains(target);
  }
  protected outside(e: Event) {
    if (this.open() && !this.inside(e.target)) this.open.set(null);
  }
  protected left(e: FocusEvent) {
    if (e.relatedTarget && !this.inside(e.relatedTarget)) this.open.set(null);
  }
}
