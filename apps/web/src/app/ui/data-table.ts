import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Page } from '@mowapp/shared';
import { download, toSheet } from '../core/sheet';
import { Icon } from './icon';
import { type Action, More } from './more';
import { Pager } from './pager';
import { State } from './state';
import { Tag, type Tone } from './tag';
import { Toasts } from './toasts';

export interface Column<T> {
  label: string;
  text: (row: T) => string;
  /** Si se indica, la columna se puede ordenar por esta clave. */
  sort?: string;
  numeric?: boolean;
  /** Sin partir en dos líneas, como una fecha. */
  whole?: boolean;
  /** Si es un estado, su color; `null`, sin él. */
  tag?: (row: T) => Tone | null;
  /** El valor para la hoja de cálculo, cuando no es el texto: un número, sin su unidad. */
  raw?: (row: T) => string | number | null;
  /** En el móvil, la cifra que se ve junto al nombre. Si no se dice, la última con números. */
  main?: boolean;
  /** Solo con sitio de sobra. En la hoja de cálculo y en el móvil sale siempre. */
  spare?: boolean;
  /** Lo que suma la columna. Si alguna lo lleva, la tabla termina con una fila de totales. */
  total?: string;
}

/** Desde qué ancho es una tabla: con todas sus columnas o, si lleva pocas, en medio hueco. */
const WIDE = {
  table: '@3xl:table',
  head: '@3xl:table-header-group',
  body: '@3xl:table-row-group',
  foot: '@3xl:table-footer-group',
  row: '@3xl:table-row @3xl:p-0',
  cell: '@3xl:table-cell @3xl:px-3 @5xl:px-4 @3xl:py-3 ',
  right: '@3xl:text-right',
  label: '@3xl:hidden',
  open: '@3xl:-my-2.5',
  /** Lo que no se suma no ocupa sitio en las fichas. */
  gap: 'hidden @3xl:table-cell',
};
const COMPACT: typeof WIDE = {
  table: '@md:table',
  head: '@md:table-header-group',
  body: '@md:table-row-group',
  foot: '@md:table-footer-group',
  row: '@md:table-row @md:p-0',
  cell: '@md:table-cell @md:px-3 @md:py-3 @md:first:pl-5 @md:last:pr-5 ',
  right: '@md:text-right',
  label: '@md:hidden',
  open: '@md:-my-2.5',
  gap: 'hidden @md:table-cell',
};

/** Una lista entera, como una sola página. */
export const whole = <T>(items: T[]): Page<T> => ({
  items,
  total: items.length,
  page: 1,
  pageSize: Math.max(1, items.length),
});

/** En el móvil: nombre y cifra arriba, un dato y el estado debajo y lo demás al abrir la fila. */
const SPOTS = {
  name: 'col-start-1 row-start-1 min-w-0 ',
  main: 'col-start-2 row-start-1 text-right font-semibold ',
  brief: 'col-start-1 row-start-2 text-ink-2 text-sm ',
  state: 'col-start-2 row-start-2 justify-self-end ',
  rest: 'col-span-full ',
};

/** Tabla con orden y paginación en servidor. En el móvil cada fila se resume y se abre para ver lo demás. */
@Component({
  selector: 'mw-table',
  imports: [Icon, More, Pager, RouterLink, State, Tag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Es tabla o fichas según el sitio que tiene, no según el ancho de la pantalla.
  host: { class: '@container block overflow-hidden' },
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
      <table
        class="block w-full text-left"
        [class]="at().table"
        [class.opacity-60]="busy()"
        [attr.aria-busy]="busy()"
      >
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead class="hidden" [class]="at().head">
          <tr class="border-line text-ink-2 bg-sunken border-b">
            @for (c of columns(); track c.label) {
              <th
                scope="col"
                class="h-11 px-3 text-sm whitespace-nowrap"
                [class]="(compact() ? 'first:pl-5 last:pr-5' : '@5xl:px-4') + (c.spare ? ' ' + spare : '')"
                [class.text-right]="c.numeric"
                [attr.aria-sort]="ariaSort(c)"
              >
                @if (c.sort) {
                  <button
                    class="hover:text-ink group/sort inline-flex min-h-11 items-center gap-1 font-semibold"
                    [class.text-ink]="ariaSort(c) !== 'none'"
                    (click)="toggle(c.sort)"
                  >
                    {{ c.label }}
                    @if (sort() === c.sort || sort() === '-' + c.sort) {
                      <mw-icon [name]="sort().startsWith('-') ? 'down' : 'up'" [size]="14" />
                    } @else {
                      <mw-icon class="opacity-35 group-hover/sort:opacity-100" name="sort" [size]="14" />
                    }
                  </button>
                } @else {
                  <span class="font-semibold">{{ c.label }}</span>
                }
              </th>
            }
            @if (actions()) {
              <th scope="col" class="w-14"><span class="sr-only">Acciones</span></th>
            }
          </tr>
        </thead>
        <tbody class="block" [class]="at().body">
          @for (row of rows(); track $index) {
            <tr
              class="border-line hover:bg-sunken grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 gap-y-0.5 border-b py-2 pr-2 pl-4"
              [class.last:border-0]="!paged() && !totals()"
              [class]="at().row"
            >
              @for (c of columns(); track c.label; let first = $first) {
                <td
                  [class]="
                    at().cell +
                    (c.numeric ? at().right + ' ' : '') +
                    (c.spare ? spare + ' ' : '') +
                    spots[spot(c, row)] +
                    (spot(c, row) === 'rest'
                      ? opened().has(row)
                        ? 'flex justify-between gap-4 py-1'
                        : 'hidden'
                      : '')
                  "
                  [class.font-medium]="first"
                  [class.tabular-nums]="c.numeric"
                  [class.whitespace-nowrap]="c.numeric || c.whole || c.sort === 'date'"
                >
                  @if (!first) {
                    <span
                      [class]="at().label + (spot(c, row) === 'rest' ? ' text-ink-2 text-sm' : ' sr-only')"
                      >{{ c.label }}</span
                    >
                  }
                  @if (first && link()) {
                    <a
                      class="inline-flex min-h-11 items-center font-semibold underline decoration-[var(--line)] decoration-2 underline-offset-4 hover:decoration-current @3xl:font-medium"
                      [class]="at().open"
                      [routerLink]="link()!(row)"
                      >{{ c.text(row) }}</a
                    >
                  } @else if (first && editable()?.(row)) {
                    <button
                      class="min-h-11 text-left font-semibold @3xl:font-medium underline decoration-[var(--line)] decoration-2 underline-offset-4 hover:decoration-current"
                      [class]="at().open"
                      (click)="edit.emit(row)"
                    >
                      {{ c.text(row) }}<span class="sr-only">. {{ openLabel() }}</span>
                    </button>
                  } @else if (c.tag?.(row); as tone) {
                    <mw-tag [tone]="tone">{{ c.text(row) }}</mw-tag>
                  } @else {
                    <span class="min-w-0">{{ c.text(row) }}</span>
                  }
                </td>
              }
              @if (more()) {
                <td class="col-start-3 row-span-2 row-start-1" [class]="at().label">
                  <button
                    class="text-ink-2 rounded-plot grid size-11 place-items-center"
                    [attr.aria-expanded]="opened().has(row)"
                    [attr.aria-label]="'Más de ' + columns()[0]!.text(row)"
                    (click)="open(row)"
                  >
                    <mw-icon [name]="opened().has(row) ? 'up' : 'down'" [size]="18" />
                  </button>
                </td>
              }
              @if (actions(); as list) {
                <td
                  [class]="
                    at().cell + 'col-span-full text-right ' + (opened().has(row) || !more() ? '' : 'hidden')
                  "
                >
                  @if (list(row); as own) {
                    @if (own.length) {
                      <mw-more [name]="columns()[0]!.text(row)" [actions]="own" />
                    }
                  }
                </td>
              }
            </tr>
          }
        </tbody>
        @if (totals()) {
          <tfoot class="block" [class]="at().foot">
            <tr class="bg-sunken grid grid-cols-2 gap-x-4 gap-y-1 p-4 font-semibold" [class]="at().row">
              @for (c of columns(); track c.label; let first = $first) {
                @if (first) {
                  <th scope="row" class="col-span-2 text-left" [class]="at().cell">Total</th>
                } @else {
                  <td
                    class="tabular-nums"
                    [class]="at().cell + (c.numeric ? at().right : '') + (c.total ? '' : ' ' + at().gap)"
                    [class.whitespace-nowrap]="c.numeric"
                  >
                    <span class="text-ink-2 block text-sm font-normal" [class]="at().label">{{
                      c.label
                    }}</span>
                    {{ c.total }}
                  </td>
                }
              }
              @if (actions()) {
                <td [class]="at().gap"></td>
              }
            </tr>
          </tfoot>
        }
      </table>
      @if (paged() || file()) {
        <mw-pager
          [page]="page()!.page"
          [pageSize]="page()!.pageSize"
          [total]="page()!.total"
          (go)="go.emit($event)"
        >
          @if (file()) {
            <button
              class="hover:text-ink mr-auto flex min-h-11 items-center gap-2 font-medium underline-offset-4 hover:underline disabled:opacity-45"
              [disabled]="saving()"
              (click)="save()"
            >
              <mw-icon name="download" [size]="16" />Descargar para Excel
            </button>
          }
        </mw-pager>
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
  /** Con pocas columnas, para medio ancho. */
  readonly compact = input(false);
  protected readonly at = computed(() => (this.compact() ? COMPACT : WIDE));
  readonly failed = input(false);
  /** Qué decir si no hay nada; vacío, que se quiten filtros. */
  readonly empty = input('');
  /** Lo que se puede hacer con cada fila, en un botón «…». */
  readonly actions = input<((row: T) => Action[]) | null>(null);
  /** Nombre del archivo. Con él, la tabla se puede descargar. */
  readonly file = input('');
  /** Todas las filas, si la lista va por páginas. */
  readonly every = input<(() => Promise<T[]>) | null>(null);
  /** Filas que se pueden abrir para editarlas. */
  /** A dónde lleva el nombre de cada fila, si es a otra página. */
  readonly link = input<((row: T) => string[]) | null>(null);
  protected readonly spare = '@3xl:@max-5xl:hidden';
  readonly editable = input<((row: T) => boolean) | null>(null);
  /** Qué pasa al abrir una fila, para lectores de pantalla. */
  readonly openLabel = input('Editar');
  readonly edit = output<T>();
  readonly sortChange = output<string>();
  readonly go = output<number>();
  readonly retry = output();

  protected readonly rows = computed(() => this.page()?.items ?? []);
  protected readonly totals = computed(() => this.columns().some((c) => c.total));

  protected readonly spots = SPOTS;
  /** En el móvil, qué columna va en cada sitio. */
  private readonly places = computed(() => {
    const [name, ...others] = this.columns();
    const state = others.find((c) => c.tag);
    const main = others.find((c) => c.main) ?? others.findLast((c) => c.numeric);
    const left = others.filter((c) => c !== state && c !== main);
    const brief = left.find((c) => c.sort === 'date' || c.whole) ?? left[0];
    return { name, main, state, brief };
  });
  protected spot(c: Column<T>, row?: T): keyof typeof SPOTS {
    const { name, main, state, brief } = this.places();
    return c === name
      ? 'name'
      : c === main
        ? 'main'
        : c === state
          ? row && !c.tag!(row)
            ? 'rest'
            : 'state'
          : c === brief
            ? 'brief'
            : 'rest';
  }
  /** Si al abrir una fila se ve algo más. */
  protected readonly more = computed(() => this.columns().some((c) => this.spot(c) === 'rest'));
  protected readonly opened = linkedSignal<T[], ReadonlySet<T>>({
    source: this.rows,
    computation: () => new Set(),
  });
  protected open(row: T) {
    this.opened.update((all) => {
      const next = new Set(all);
      if (!next.delete(row)) next.add(row);
      return next;
    });
  }

  private readonly toasts = inject(Toasts);
  protected readonly saving = signal(false);
  protected async save() {
    this.saving.set(true);
    try {
      const rows = (await this.every()?.()) ?? this.rows();
      const columns = this.columns();
      download(
        this.file(),
        toSheet(
          columns.map((c) => c.label),
          rows.map((row) => columns.map((c) => (c.raw ? c.raw(row) : c.text(row)))),
        ),
      );
    } catch {
      this.toasts.show('No se ha podido descargar la tabla. Inténtalo de nuevo.', 'error');
    } finally {
      this.saving.set(false);
    }
  }

  protected ariaSort(c: Column<T>) {
    if (!c.sort) return null;
    return this.sort() === c.sort ? 'ascending' : this.sort() === `-${c.sort}` ? 'descending' : 'none';
  }
  protected toggle(key: string) {
    this.sortChange.emit(this.sort() === `-${key}` ? key : `-${key}`);
  }
}
