import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { live } from '../core/records';

/** Lleva a lo archivado de una sección y vuelve. Si no hay nada archivado, no sale. */
@Component({
  selector: 'mw-archived',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (open()) {
      <a class="btn btn-quiet" [routerLink]="to()">{{ back() }}</a>
    } @else if (count()) {
      <a class="btn btn-quiet" [routerLink]="to()" [queryParams]="{ archivados: 1 }"
        >{{ label() }} ({{ count() }})</a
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
  /** Solo los de una categoría del almacén. */
  readonly category = input<string>();
  private readonly list = live<{ category?: string }[]>(() => `/api/v1/${this.path()}?archived=true`);
  protected readonly count = computed(() => {
    const rows = this.list.hasValue() ? this.list.value() : [];
    return rows.filter((r) => !this.category() || r.category === this.category()).length;
  });
}
