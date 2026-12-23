import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../core/session';
import { ThemeService } from '../core/theme';
import { Icon, type IconName } from '../ui/icon';
import { Mark } from '../ui/mark';
import { TipOutlet } from '../ui/tip';
import { ToastOutlet } from '../ui/toasts';
import { PaletteLauncher } from './palette';
import { UserMenu } from './user-menu';

@Component({
  selector: 'mw-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Mark, ToastOutlet, TipOutlet, UserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'shortcut($event)' },
  styles: `
    .on {
      background: var(--accent);
      color: var(--on-accent);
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
          class="title flex min-h-11 items-center gap-2.5 px-2 text-lg md:w-56 md:shrink-0 md:px-5"
          aria-label="Mowapp, ir al panel"
        >
          <mw-mark />Mowapp
        </a>
        <button
          class="field text-ink-2 hidden max-w-xl min-w-0 flex-1 cursor-pointer items-center gap-3 text-left md:ml-8 md:flex"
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
          <mw-user-menu />
        </div>
      </header>
    }
    <div [class.md:pl-56]="session.ready()">
      @if (session.ready()) {
        <aside
          class="bg-surface border-line fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:top-16 md:right-auto md:w-56 md:overflow-y-auto md:border-t-0 md:border-r md:p-3"
        >
          <nav class="flex gap-1 p-1 md:flex-col md:p-0" aria-label="Principal">
            @for (l of links(); track l.path) {
              <a
                [routerLink]="l.path"
                routerLinkActive="on"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: l.path === '/' }"
                [class]="
                  l.only === 'wide' ? 'hidden md:flex' : l.only === 'narrow' ? 'flex md:hidden' : 'flex'
                "
                class="rounded-plot text-ink-2 hover:bg-sunken min-h-13 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base"
              >
                <mw-icon [name]="l.icon" />{{ l.label }}
              </a>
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
            ? 'mx-auto min-h-[calc(100dvh-4rem)] max-w-[110rem] px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10'
            : ''
        "
      >
        <router-outlet />
      </main>
    </div>
    <mw-toasts />
    <mw-tip-outlet />
  `,
})
export class App {
  protected readonly theme = inject(ThemeService);
  protected readonly palette = inject(PaletteLauncher);
  protected readonly session = inject(Session);
  /** `wide`: solo en el menú lateral. En el móvil se llega desde «Más», que solo sale allí (`narrow`). */
  protected readonly links = computed(() => {
    const links: { path: string; label: string; icon: IconName; only?: 'wide' | 'narrow' }[] = [
      { path: '/', label: 'Panel', icon: 'panel' },
      { path: '/agenda', label: 'Agenda', icon: 'agenda' },
      { path: '/labores', label: 'Labores', icon: 'work' },
      { path: '/cosechas', label: 'Cosechas', icon: 'harvest', only: 'wide' },
      { path: '/campo', label: 'Campo', icon: 'plots' },
      { path: '/almacen', label: 'Almacén', icon: 'stock', only: 'wide' },
    ];
    if (this.session.can('sales.view'))
      links.push({ path: '/ventas', label: 'Ventas', icon: 'sales', only: 'wide' });
    if (this.session.can('costs.manage'))
      links.push({ path: '/costes', label: 'Costes', icon: 'payments', only: 'wide' });
    if (this.session.can('team.manage'))
      links.push({ path: '/equipo', label: 'Equipo', icon: 'team', only: 'wide' });
    links.push(
      { path: '/empresa', label: 'Empresa', icon: 'company', only: 'wide' },
      { path: '/mas', label: 'Más', icon: 'more', only: 'narrow' },
    );
    return links;
  });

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
