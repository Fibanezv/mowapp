import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { num } from '../core/format';
import { Icon } from './icon';

/** Pie de una tabla o de una lista: cuántos hay, cuáles se ven y, si no caben, las páginas. */
@Component({
  selector: 'mw-pager',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-sunken text-ink-2 flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-4 text-sm',
  },
  template: `
    <p class="tabular-nums" aria-live="polite">{{ range() }}</p>
    <ng-content />
    @if (pages() > 1) {
      <nav class="-mr-2 flex items-center gap-1" aria-label="Páginas">
        <button
          class="hover:text-ink hover:bg-surface rounded-plot grid size-11 place-items-center disabled:pointer-events-none disabled:opacity-35"
          aria-label="Página anterior"
          [disabled]="page() <= 1"
          (click)="go.emit(page() - 1)"
        >
          <mw-icon name="left" [size]="18" />
        </button>
        <span class="tabular-nums"
          >Página <span class="text-ink font-semibold">{{ num(page()) }}</span> de {{ num(pages()) }}</span
        >
        <button
          class="hover:text-ink hover:bg-surface rounded-plot grid size-11 place-items-center disabled:pointer-events-none disabled:opacity-35"
          aria-label="Página siguiente"
          [disabled]="page() >= pages()"
          (click)="go.emit(page() + 1)"
        >
          <mw-icon name="right" [size]="18" />
        </button>
      </nav>
    }
  `,
})
export class Pager {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly total = input.required<number>();
  readonly go = output<number>();
  protected readonly num = num;
  protected readonly pages = computed(() => Math.ceil(this.total() / Math.max(1, this.pageSize())));
  protected readonly range = computed(() => {
    const [total, size] = [this.total(), this.pageSize()];
    if (this.pages() <= 1) return total === 1 ? '1 resultado' : `${num(total)} resultados`;
    const from = (this.page() - 1) * size + 1;
    return `${num(from)}–${num(Math.min(total, from + size - 1))} de ${num(total)}`;
  });
}
