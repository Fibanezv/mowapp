import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ItemCategory } from '@mowapp/shared';
import { live } from '../core/records';
import { inGroup, type StockGroup } from '../core/stock';
import { Icon } from '../ui/icon';

/** Lleva a lo archivado de una sección y vuelve. Si no hay nada archivado, no sale. */
@Component({
  selector: 'mw-archived',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (open()) {
      <a class="btn btn-quiet" [routerLink]="to()"><mw-icon name="left" [size]="18" />{{ back() }}</a>
    } @else if (count()) {
      <a class="btn btn-archive" [routerLink]="to()" [queryParams]="{ archivados: 1 }"
        ><mw-icon name="archive" [size]="18" />{{ label() }} ({{ count() }})</a
      >
    }
  `,
})
export class Archived {
  /** Lista de la API: `farms`, `plots`, `crops`… */
  readonly path = input.required<string>();
  /** Página que enseña lo archivado con `?archivados=1`. */
  readonly to = input.required<string>();
  readonly label = input('Archivados');
  readonly back = input('Volver a la lista');
  /** Se está viendo lo archivado. */
  readonly open = input(false);
  /** Solo los de una parte del almacén. */
  readonly group = input<StockGroup>('all');
  private readonly list = live<{ category?: ItemCategory }[]>(() => `/api/v1/${this.path()}?archived=true`);
  protected readonly count = computed(() => {
    const rows = this.list.hasValue() ? this.list.value() : [];
    return rows.filter((r) => !r.category || inGroup(r.category, this.group())).length;
  });
}
