import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { Icon } from './icon';

/** Cuántos de estos están puestos. */
export const chosen = (...values: unknown[]) => values.filter(Boolean).length;

/**
 * Filtros de una lista. Lo que lleva `search` se ve siempre; en el móvil, lo demás se abre con un botón que dice
 * cuántos hay puestos.
 */
@Component({
  selector: 'mw-filters',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-end gap-3' },
  template: `
    <div class="contents max-sm:block max-sm:min-w-0 max-sm:flex-1 max-sm:empty:hidden">
      <ng-content select="[search]" />
    </div>
    <button class="btn btn-quiet sm:hidden" [attr.aria-expanded]="open()" (click)="open.set(!open())">
      <mw-icon name="filter" [size]="18" />{{ count() ? 'Filtros (' + count() + ')' : 'Filtros' }}
    </button>
    <div
      class="contents max-sm:w-full max-sm:flex-wrap max-sm:items-end max-sm:gap-3"
      [class]="open() ? 'max-sm:flex' : 'max-sm:hidden'"
    >
      <ng-content />
    </div>
  `,
})
export class Filters {
  /** Cuántos hay puestos, sin contar la búsqueda. */
  readonly count = input(0);
  protected readonly open = signal(false);
}
