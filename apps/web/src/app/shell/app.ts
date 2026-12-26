import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { OpenFromLink } from '../core/open-from-link';
import { Session } from '../core/session';
import { ThemeService } from '../core/theme';
import { Icon } from '../ui/icon';
import { Mark } from '../ui/mark';
import { reveal } from '../ui/tabs';
import { TipOutlet } from '../ui/tip';
import { ToastOutlet } from '../ui/toasts';
import { Bell } from './bell';
import { Menu } from './menu';
import { PaletteLauncher } from './palette';
import { UserMenu } from './user-menu';

@Component({
  selector: 'mw-root',
  imports: [Bell, RouterOutlet, RouterLink, Icon, Mark, ToastOutlet, TipOutlet, UserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'shortcut($event)' },
  styles: `
    [aria-current='page'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    /* La sección de la página abierta. En el móvil sus páginas no están en la barra: se marca ella. */
    .within:not([aria-current]) {
      color: var(--ink);
    }
    @media (width < 48rem) {
      .within:not([aria-current]) {
        background: var(--accent);
        color: var(--on-accent);
      }
    }
  `,
  template: `
    <a
      href="#contenido"
      class="btn btn-primary fixed top-2 left-2 z-[1300] -translate-y-20 focus:translate-y-0"
      (click)="skip($event)"
      >Saltar al contenido</a
    >
    @if (session.ready()) {
      <header
        class="bg-surface border-line sticky top-0 z-50 flex h-16 items-center gap-1 border-b px-2 sm:gap-2 md:pr-6 md:pl-0"
      >
        <a
          routerLink="/"
          class="title flex min-h-11 items-center gap-2.5 px-2 text-lg md:w-60 md:shrink-0 md:px-5"
          aria-label="Mowapp, ir al dashboard"
        >
          <mw-mark />Mowapp
        </a>
        <button
          class="field text-ink-2 ml-5 hidden max-w-xl min-w-0 flex-1 cursor-pointer items-center gap-3 text-left md:flex"
          aria-label="Buscar"
          (click)="palette.open()"
        >
          <mw-icon name="search" [size]="18" /><span class="truncate"
            >Buscar una finca, parcela, página o acción</span
          ><kbd
            class="border-line ml-auto shrink-0 rounded-[5px] border px-1.5 py-0.5 text-xs whitespace-nowrap"
            >Ctrl K</kbd
          >
        </button>
        <div class="ml-auto flex items-center gap-1">
          <button class="btn btn-icon hover:bg-sunken md:hidden" aria-label="Buscar" (click)="palette.open()">
            <mw-icon name="search" />
          </button>
          <button
            class="btn btn-icon hover:bg-sunken"
            [attr.aria-label]="themeLabel()"
            [title]="themeLabel()"
            (click)="theme.toggle()"
          >
            <mw-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
          </button>
          <mw-bell />
          <mw-user-menu />
        </div>
      </header>
    }
    <div [class.md:pl-60]="session.ready()">
      @if (session.ready()) {
        <aside
          class="bg-surface border-line fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:top-16 md:right-auto md:w-60 md:overflow-y-auto md:border-t-0 md:border-r md:p-3"
        >
          <nav class="flex gap-1 p-1 md:flex-col md:p-0" aria-label="Principal">
            @for (s of menu.sections(); track s.path) {
              <div class="flex-1 md:flex-none">
                <a
                  [routerLink]="s.path"
                  [attr.aria-current]="menu.current() === s.path ? 'page' : null"
                  [class.within]="menu.section()?.path === s.path"
                  class="rounded-plot text-ink-2 hover:bg-sunken flex min-h-13 flex-col items-center justify-center gap-0.5 text-xs font-medium md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base"
                >
                  <mw-icon [name]="s.icon" />{{ s.label }}
                </a>
                @if (s.pages.length) {
                  <ul class="mb-1 hidden md:block">
                    @for (p of s.pages; track p.path) {
                      <li>
                        <a
                          [routerLink]="p.path"
                          [attr.aria-current]="menu.current() === p.path ? 'page' : null"
                          class="rounded-plot text-ink-2 hover:bg-sunken flex min-h-9 items-center gap-2 pr-1 pl-7 text-sm font-medium"
                          ><mw-icon [name]="p.icon" [size]="18" />{{ p.label }}</a
                        >
                      </li>
                    }
                  </ul>
                }
              </div>
            }
          </nav>
        </aside>
      }
      <main
        id="contenido"
        tabindex="-1"
        class="outline-none"
        [class]="
          session.ready()
            ? 'mx-auto min-h-[calc(100dvh-11.5rem)] max-w-[110rem] px-4 pt-4 pb-10 md:min-h-[calc(100dvh-7.5rem)] md:px-8 md:pt-6'
            : ''
        "
      >
        @if (session.ready() && menu.siblings().length) {
          <nav
            #pages
            class="relative -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1 md:hidden"
            [attr.aria-label]="'Páginas de ' + menu.section()!.label"
          >
            @for (p of menu.siblings(); track p.path) {
              <a
                class="panel text-ink-2 flex min-h-11 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap"
                [routerLink]="p.path"
                [attr.aria-current]="menu.current() === p.path ? 'page' : null"
                ><mw-icon [name]="p.icon" [size]="18" />{{ p.label }}</a
              >
            }
          </nav>
        }
        <router-outlet />
      </main>
      @if (session.ready()) {
        <!-- En el móvil la barra de abajo está fija: el pie le deja sitio. -->
        <footer
          class="bg-surface border-line text-ink-2 mb-[calc(4rem+env(safe-area-inset-bottom))] flex min-h-14 items-center justify-center border-t px-4 py-2 text-center text-sm md:mb-0 md:px-8"
        >
          <p>Copyright © {{ year }}. Desarrollado por fibanezv</p>
        </footer>
      }
    </div>
    <mw-toasts />
    <mw-tip-outlet />
  `,
})
export class App {
  private readonly pages = viewChild<ElementRef<HTMLElement>>('pages');
  constructor() {
    inject(OpenFromLink).listen();
    // En el móvil no caben todas las páginas: la que se está viendo no puede quedar fuera.
    afterRenderEffect(() => {
      const nav = this.pages()?.nativeElement;
      this.menu.current();
      const own = nav?.querySelector<HTMLElement>('[aria-current]');
      if (nav && own) reveal(nav, own);
    });
  }
  protected readonly year = new Date().getFullYear();
  protected readonly theme = inject(ThemeService);
  protected readonly palette = inject(PaletteLauncher);
  protected readonly session = inject(Session);
  protected readonly menu = inject(Menu);
  protected themeLabel() {
    return this.theme.theme() === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  }
  protected skip(e: Event) {
    e.preventDefault();
    document.getElementById('contenido')?.focus();
  }
  protected shortcut(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.palette.open();
    }
  }
}
