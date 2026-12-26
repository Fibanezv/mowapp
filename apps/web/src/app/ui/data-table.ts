import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Page } from '@mowapp/shared';
import { Icon } from './icon';
import { State } from './state';

export interface Column<T> {
  label: string;
  text: (row: T) => string;
  /** Si se indica, la columna se puede ordenar por esta clave. */
  sort?: string;
  numeric?: boolean;
}

/** Tabla con orden y paginación en servidor. En móvil cada fila pasa a ser una ficha. */
@Component({
  selector: 'mw-table',
  imports: [Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Es tabla o fichas según el sitio que tiene, no según el ancho de la pantalla.
  host: { class: '@container block' },
  template: `
    @if (failed()) {
      <mw-state
        class="p-5"
        kind="error"
        title="No se ha podido cargar la lista"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="retry.emit()"
      />
    } @else if (!page()) {
      <mw-state class="p-5" kind="loading" />
    } @else if (!rows().length) {
      <mw-state
        class="p-5"
        [title]="empty() || 'Nada con estos filtros'"
        [text]="empty() ? '' : 'Prueba con otra palabra o quita algún filtro.'"
      />
    } @else {
      <table class="block w-full text-left @3xl:table" [class.opacity-60]="busy()" [attr.aria-busy]="busy()">
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead class="hidden @3xl:table-header-group">
          <tr class="border-line border-b">
            @for (c of columns(); track c.label) {
              <th
                scope="col"
                class="px-3 py-1 text-sm @5xl:px-4"
                [class.text-right]="c.numeric"
                [attr.aria-sort]="ariaSort(c)"
              >
                @if (c.sort) {
                  <button
                    class="inline-flex min-h-11 items-center gap-1 font-semibold"
                    (click)="toggle(c.sort)"
                  >
                    {{ c.label }}
                    @if (sort() === c.sort || sort() === '-' + c.sort) {
                      <mw-icon [name]="sort().startsWith('-') ? 'down' : 'up'" [size]="14" />
                    }
                  </button>
                } @else {
                  <span class="font-semibold">{{ c.label }}</span>
                }
              </th>
            }
          </tr>
        </thead>
        <tbody class="block @3xl:table-row-group">
          @for (row of rows(); track $index) {
            <tr
              class="border-line hover:bg-sunken grid grid-cols-2 gap-x-4 gap-y-1 border-b p-4 @3xl:table-row @3xl:p-0"
            >
              @for (c of columns(); track c.label; let first = $first) {
                <td
                  class="@3xl:px-3 @5xl:px-4 @3xl:py-3"
                  [class.col-span-2]="first"
                  [class.font-medium]="first"
                  [class]="c.numeric ? '@3xl:text-right' : ''"
                  [class.tabular-nums]="c.numeric"
                  [class.whitespace-nowrap]="c.numeric || c.sort === 'date'"
                >
                  @if (!first) {
                    <span class="text-ink-2 block text-sm @3xl:hidden">{{ c.label }}</span>
                  }
                  @if (first && editable()?.(row)) {
                    <button
                      class="min-h-11 text-left underline decoration-[var(--line)] decoration-2 underline-offset-4 hover:decoration-current @3xl:-my-2.5"
                      (click)="edit.emit(row)"
                    >
                      {{ c.text(row) }}<span class="sr-only">. {{ openLabel() }}</span>
                    </button>
                  } @else {
                    {{ c.text(row) }}
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
      @if (paged()) {
        <nav class="flex flex-wrap items-center justify-between gap-3 p-4" aria-label="Páginas">
          <p class="text-ink-2 tabular-nums" aria-live="polite">{{ range() }}</p>
          <div class="flex gap-2">
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página anterior"
              [disabled]="page()!.page <= 1"
              (click)="go.emit(page()!.page - 1)"
            >
              <mw-icon name="left" />
            </button>
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página siguiente"
              [disabled]="page()!.page >= pages()"
              (click)="go.emit(page()!.page + 1)"
            >
              <mw-icon name="right" />
            </button>
          </div>
        </nav>
      }
    }
  `,
})
export class DataTable<T> {
  readonly caption = input.required<string>();
  readonly columns = input.required<Column<T>[]>();
  readonly page = input.required<Page<T> | null>();
  readonly sort = input('');
  readonly busy = input(false);
  /** Sin páginas, cuando la lista ya viene entera. */
  readonly paged = input(true);
  readonly failed = input(false);
  /** Qué decir si no hay nada; vacío, que se quiten filtros. */
  readonly empty = input('');
  /** Filas que se pueden abrir para editarlas. */
  readonly editable = input<((row: T) => boolean) | null>(null);
  /** Qué pasa al abrir una fila, para lectores de pantalla. */
  readonly openLabel = input('Editar');
  readonly edit = output<T>();
  readonly sortChange = output<string>();
  readonly go = output<number>();
  readonly retry = output();

  protected readonly rows = computed(() => this.page()?.items ?? []);
  protected readonly pages = computed(() =>
    Math.ceil((this.page()?.total ?? 0) / (this.page()?.pageSize ?? 1)),
  );
  protected readonly range = computed(() => {
    const p = this.page();
    if (!p) return '';
    const from = (p.page - 1) * p.pageSize + 1;
    return `${from}–${from + p.items.length - 1} de ${p.total}`;
  });

  protected ariaSort(c: Column<T>) {
    if (!c.sort) return null;
    return this.sort() === c.sort ? 'ascending' : this.sort() === `-${c.sort}` ? 'descending' : 'none';
  }
  protected toggle(key: string) {
    this.sortChange.emit(this.sort() === `-${key}` ? key : `-${key}`);
  }
}
