import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

export interface Step {
  label: string;
  /** Cuándo se hizo o qué falta. */
  note?: string;
  done: boolean;
}

/** Los pasos de un pedido o de una compra, en orden: los hechos y el que toca ahora. */
@Component({
  selector: 'mw-steps',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<ol class="flex max-sm:flex-col max-sm:gap-1 sm:gap-2">
    @for (s of steps(); track s.label; let i = $index) {
      <li
        class="flex min-w-0 flex-1 gap-2.5 sm:flex-col sm:gap-2"
        [attr.aria-current]="next() === i ? 'step' : null"
      >
        <span class="h-1.5 rounded-[3px] max-sm:hidden" [class]="s.done ? 'bg-primary' : 'bg-line'"></span>
        <span class="flex min-h-8 items-start gap-2 leading-snug">
          <span
            class="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]"
            [class]="
              s.done
                ? 'bg-primary border-primary text-on-primary'
                : next() === i
                  ? 'border-primary'
                  : 'border-line'
            "
          >
            @if (s.done) {
              <mw-icon name="check" [size]="12" />
            }
          </span>
          <span class="min-w-0"
            ><span [class]="s.done || next() === i ? 'font-medium' : 'text-ink-2'">{{ s.label }}</span
            ><span class="sr-only">{{ s.done ? ', hecho' : '' }}</span>
            @if (s.note) {
              <span class="text-ink-2 block text-sm">{{ s.note }}</span>
            }
          </span>
        </span>
      </li>
    }
  </ol>`,
})
export class Steps {
  readonly steps = input.required<Step[]>();
  protected next() {
    return this.steps().findIndex((s) => !s.done);
  }
}
