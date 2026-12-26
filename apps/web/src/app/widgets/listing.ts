import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { num } from '../core/format';
import { Icon, type IconName } from '../ui/icon';
import { type ListArt, ListArtwork } from '../ui/list-art';

export interface ListItem {
  id: string;
  name: string;
  link: string | string[];
  query?: Params;
  detail: string;
  /** Segunda línea: caducidad, estado… */
  more?: string;
  /** Lo que pide atención: el detalle o, si la hay, la segunda línea. */
  warn?: boolean;
  /** La cifra que lo resume. */
  value?: string;
  /** Debajo de la cifra. */
  note?: string;
  art: ListArt;
}

const KEY = 'mowapp.listados';
/** Los que se enseñan de una vez; con más, también hay buscador. */
const STEP = 12;
type Shape = 'cards' | 'rows';
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const saved = (): Record<string, Shape> => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Shape> | null) ?? {};
  } catch {
    return {};
  }
};

/** Todos los elementos de una sección, en tarjetas o en filas. Va al final de su resumen. */
@Component({
  selector: 'mw-listing',
  imports: [Icon, ListArtwork, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mt-8 block' },
  template: `
    <section [attr.aria-label]="title()">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div class="leading-snug">
          <h2 class="title text-lg">{{ title() }}</h2>
          <p class="text-ink-2 text-sm" aria-live="polite">{{ count() }}</p>
        </div>
        <div class="flex items-center gap-2" [class.max-sm:w-full]="items().length > step">
          @if (items().length > step) {
            <input
              class="field min-w-0 sm:w-64"
              type="search"
              placeholder="Buscar en el listado"
              [attr.aria-label]="'Buscar en ' + title()"
              [value]="q()"
              (input)="search($event)"
            />
          }
          <div
            class="border-line bg-surface flex shrink-0 gap-0.5 rounded-[8px] border p-0.5 max-sm:ml-auto"
            role="group"
            aria-label="Formato del listado"
          >
            @for (s of shapes; track s.id) {
              <button
                class="grid size-11 place-items-center rounded-[6px]"
                [class]="shape() === s.id ? 'bg-accent text-on-accent' : 'text-ink-2 hover:bg-sunken'"
                [attr.aria-pressed]="shape() === s.id"
                [attr.aria-label]="s.label"
                [title]="s.label"
                (click)="choose(s.id)"
              >
                <mw-icon [name]="s.icon" />
              </button>
            }
          </div>
        </div>
      </header>
      @if (!found().length) {
        <p class="panel text-ink-2 p-5">
          {{ q() ? 'Nada con «' + q() + '».' : 'No hay nada que enseñar todavía.' }}
        </p>
      } @else if (shape() === 'cards') {
        <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" [attr.aria-label]="label()">
          @for (c of shown(); track c.id) {
            <li class="min-w-0">
              <a
                class="panel group flex h-full flex-col overflow-hidden"
                [routerLink]="c.link"
                [queryParams]="c.query"
              >
                <mw-list-art class="border-line h-24 border-b sm:h-28" [art]="c.art" [name]="c.name" />
                <span class="flex flex-1 items-center gap-3 px-4 py-3">
                  <span class="min-w-0 flex-1 leading-snug"
                    ><span class="block font-semibold break-words underline-offset-4 group-hover:underline">{{
                      c.name
                    }}</span
                    ><span class="block text-sm" [class]="tone(c, !c.more)">{{ c.detail }}</span>
                    @if (c.more) {
                      <span class="block text-sm" [class]="tone(c, true)">{{ c.more }}</span>
                    }
                  </span>
                  @if (c.value) {
                    <span class="text-right whitespace-nowrap"
                      ><span class="figure block text-xl">{{ c.value }}</span>
                      @if (c.note) {
                        <span class="text-ink-2 text-sm">{{ c.note }}</span>
                      }
                    </span>
                  }
                </span>
              </a>
            </li>
          }
        </ul>
      } @else {
        <ul class="panel overflow-hidden" [attr.aria-label]="label()">
          @for (c of shown(); track c.id) {
            <li class="border-line border-b last:border-b-0">
              <a
                class="group hover:bg-sunken flex min-h-15 items-center gap-3 px-3 py-2 sm:gap-4 sm:px-4"
                [routerLink]="c.link"
                [queryParams]="c.query"
              >
                <mw-list-art class="size-11 shrink-0 rounded-[6px]" small [art]="c.art" [name]="c.name" />
                <span
                  class="grid min-w-0 flex-1 items-center gap-x-6 leading-snug lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]"
                >
                  <span class="font-semibold break-words underline-offset-4 group-hover:underline">{{
                    c.name
                  }}</span>
                  <span class="text-sm lg:text-base" [class]="tone(c, !c.more)">{{ c.detail }}</span>
                  @if (c.more) {
                    <span class="text-sm lg:text-base" [class]="tone(c, true)">{{ c.more }}</span>
                  }
                </span>
                @if (c.value) {
                  <span class="text-right whitespace-nowrap lg:min-w-36"
                    ><span class="figure text-lg">{{ c.value }}</span>
                    @if (c.note) {
                      <span class="text-ink-2 text-sm max-sm:block sm:ml-1.5">{{ c.note }}</span>
                    }
                  </span>
                }
                <mw-icon class="text-ink-2 max-sm:hidden" name="right" [size]="18" />
              </a>
            </li>
          }
        </ul>
      }
      @if (found().length > shown().length) {
        <button class="btn btn-quiet mt-4" (click)="limit.set(limit() + step)">
          <mw-icon name="down" [size]="18" />Ver más
        </button>
      }
    </section>
  `,
})
export class Listing {
  /** «Listado de…». */
  readonly title = input.required<string>();
  /** Nombre de la lista para lectores de pantalla. */
  readonly label = input.required<string>();
  readonly items = input.required<ListItem[]>();

  protected readonly step = STEP;
  protected readonly shapes: { id: Shape; label: string; icon: IconName }[] = [
    { id: 'cards', label: 'Ver en tarjetas', icon: 'cards' },
    { id: 'rows', label: 'Ver en lista', icon: 'list' },
  ];
  /** Cada listado recuerda su formato en este navegador. */
  protected readonly shape = linkedSignal<Shape>(() => (saved()[this.title()] === 'rows' ? 'rows' : 'cards'));
  protected readonly q = signal('');
  protected readonly limit = linkedSignal({ source: this.q, computation: () => STEP });
  protected readonly found = computed(() => {
    const words = plain(this.q()).split(/\s+/).filter(Boolean);
    return this.items().filter((i) => {
      const text = plain(`${i.name} ${i.detail} ${i.more ?? ''}`);
      return words.every((w) => text.includes(w));
    });
  });
  protected readonly shown = computed(() => this.found().slice(0, this.limit()));
  protected readonly count = computed(() => {
    const [all, found, shown] = [this.items().length, this.found().length, this.shown().length];
    return shown < found
      ? `${num(shown)} de ${num(found)}`
      : found < all
        ? `${num(found)} de ${num(all)}`
        : `${num(all)} en total`;
  });

  protected tone(item: ListItem, last: boolean) {
    return item.warn && last ? 'text-danger font-medium' : 'text-ink-2';
  }
  protected search(event: Event) {
    this.q.set((event.target as HTMLInputElement).value.trim());
  }
  protected choose(shape: Shape) {
    this.shape.set(shape);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...saved(), [this.title()]: shape }));
    } catch {
      // Sin almacenamiento, el formato dura lo que dure la página.
    }
  }
}
