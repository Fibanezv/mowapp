import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Page } from '@mowapp/shared';
import { CropSwatch } from './crop';
import { Icon } from './icon';
import { State } from './state';

export interface Column<T> {
  label: string;
  text: (row: T) => string;
  /** Si se indica, la columna se puede ordenar por esta clave. */
  sort?: string;
  numeric?: boolean;
  crop?: (row: T) => string | null;
}

/** Tabla con orden y paginación en servidor. En móvil cada fila pasa a ser una ficha. */
@Component({
  selector: 'mw-table',
  imports: [Icon, State, CropSwatch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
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
        title="Nada con estos filtros"
        text="Prueba con otra palabra o quita algún filtro."
      />
    } @else {
      <table class="block w-full text-left md:table" [class.opacity-60]="busy()" [attr.aria-busy]="busy()">
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead class="hidden md:table-header-group">
          <tr class="border-line border-b-2">
            @for (c of columns(); track c.label) {
              <th
                scope="col"
                class="px-4 py-1 text-sm"
                [class.text-right]="c.numeric"
                [attr.aria-sort]="ariaSort(c)"
              >
                @if (c.sort) {
                  <button class="inline-flex min-h-11 items-center gap-1 font-bold" (click)="toggle(c.sort)">
                    {{ c.label }}
                    @if (sort() === c.sort || sort() === '-' + c.sort) {
                      <mw-icon [name]="sort().startsWith('-') ? 'down' : 'up'" [size]="14" />
                    }
                  </button>
                } @else {
                  <span class="font-bold">{{ c.label }}</span>
                }
              </th>
            }
          </tr>
        </thead>
        <tbody class="block md:table-row-group">
          @for (row of rows(); track $index) {
            <tr
              class="border-line hover:bg-sunken grid grid-cols-2 gap-x-4 gap-y-1 border-b p-4 md:table-row md:p-0"
            >
              @for (c of columns(); track c.label; let first = $first) {
                <td
                  class="md:px-4 md:py-3"
                  [class.col-span-2]="first"
                  [class.font-bold]="first"
                  [class.md:text-right]="c.numeric"
                  [class.tabular-nums]="c.numeric"
                >
                  @if (!first) {
                    <span class="text-ink-2 block text-sm md:hidden">{{ c.label }}</span>
                  }
                  @if (c.crop) {
                    <span class="inline-flex items-center gap-2"
                      ><mw-crop-swatch class="size-5" [crop]="c.crop(row)" />{{ c.text(row) }}</span
                    >
                  } @else {
                    {{ c.text(row) }}
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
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
  `,
})
export class DataTable<T> {
  readonly caption = input.required<string>();
  readonly columns = input.required<Column<T>[]>();
  readonly page = input.required<Page<T> | null>();
  readonly sort = input('');
  readonly busy = input(false);
  readonly failed = input(false);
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
