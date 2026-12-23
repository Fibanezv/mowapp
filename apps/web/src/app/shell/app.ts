import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../core/session';
import { ThemeService } from '../core/theme';
import { Icon, type IconName } from '../ui/icon';
import { Mark } from '../ui/mark';
import { TipOutlet } from '../ui/tip';
import { ToastOutlet } from '../ui/toasts';
import { PaletteLauncher } from './palette';

@Component({
  selector: 'mw-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Mark, ToastOutlet, TipOutlet],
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
    <div [class.md:pl-56]="session.ready()">
      @if (session.ready()) {
        <aside
          class="bg-surface border-line fixed inset-x-0 bottom-0 z-50 border-t pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:flex md:w-56 md:flex-col md:border-t-0 md:border-r md:p-3"
        >
          <a routerLink="/" class="title mb-4 hidden min-h-11 items-center gap-2.5 px-2 text-lg md:flex">
            <mw-mark />Mowapp
          </a>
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
          <div class="mt-auto hidden flex-col gap-1 md:flex">
            <button
              class="rounded-plot text-ink-2 hover:bg-sunken flex min-h-11 items-center gap-3 px-3 font-medium"
              (click)="palette.open()"
            >
              <mw-icon name="search" />Buscar<kbd class="ml-auto text-xs">Ctrl K</kbd>
            </button>
            <button
              class="rounded-plot text-ink-2 hover:bg-sunken flex min-h-11 items-center gap-3 px-3 font-medium"
              (click)="theme.toggle()"
            >
              <mw-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />{{
                theme.theme() === 'dark' ? 'Modo claro' : 'Modo oscuro'
              }}
            </button>
            <hr class="border-line my-1" />
            <a
              routerLink="/cuenta"
              routerLinkActive="on"
              ariaCurrentWhenActive="page"
              class="rounded-plot hover:bg-sunken flex min-h-13 items-center gap-3 px-3 leading-tight"
            >
              <mw-icon name="person" />
              <span class="min-w-0"
                ><span class="block truncate font-medium">{{ session.view()?.user?.name }}</span
                ><span class="block text-xs opacity-75">Mi cuenta</span></span
              >
            </a>
          </div>
        </aside>
        <div class="flex items-center justify-end gap-1 px-2 pt-2 md:hidden">
          <span class="title mr-auto flex items-center gap-2 px-2"><mw-mark [size]="24" />Mowapp</span>
          <button class="btn btn-icon" aria-label="Buscar" (click)="palette.open()">
            <mw-icon name="search" />
          </button>
          <button class="btn btn-icon" [attr.aria-label]="themeLabel()" (click)="theme.toggle()">
            <mw-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
          </button>
          <a class="btn btn-icon" routerLink="/cuenta" aria-label="Mi cuenta"><mw-icon name="person" /></a>
        </div>
      }
      <main
        id="contenido"
        tabindex="-1"
        class="outline-none"
        [class]="
          session.ready() ? 'mx-auto min-h-dvh max-w-[110rem] px-4 pt-2 pb-28 md:px-8 md:pt-6 md:pb-10' : ''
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
      { path: '/hoy', label: 'Hoy', icon: 'today' },
      { path: '/agenda', label: 'Agenda', icon: 'agenda', only: 'wide' },
      { path: '/labores', label: 'Labores', icon: 'work' },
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
