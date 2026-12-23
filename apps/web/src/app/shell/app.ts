import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ThemeService } from '../core/theme';
import { Icon, type IconName } from '../ui/icon';
import { TipOutlet } from '../ui/tip';
import { ToastOutlet } from '../ui/toasts';
import { PaletteLauncher } from './palette';

@Component({
  selector: 'mw-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, ToastOutlet, TipOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'shortcut($event)' },
  styles: `
    .rail {
      background: #14201b;
      color: #dfe8e0;
    }
    :host-context([data-theme='dark']) .rail {
      background: #090e1a;
    }
    .item {
      position: relative;
      transition: color 0.15s;
    }
    .item:hover {
      color: #fff;
    }
    .item .patch {
      position: absolute;
      inset: 3px 6px;
      background: #f2c91b;
      clip-path: polygon(6% 0, 100% 8%, 95% 100%, 0 92%);
      scale: 0.6;
      opacity: 0;
      transition:
        scale 0.25s cubic-bezier(0.2, 0.9, 0.3, 1.4),
        opacity 0.12s;
    }
    .item.on {
      color: #14201b;
    }
    .item.on .patch {
      scale: 1;
      opacity: 1;
    }
    .item > :not(.patch) {
      position: relative;
    }
    main {
      view-transition-name: page;
    }
    .rail :focus-visible {
      outline-color: #8fc1ff;
    }
  `,
  template: `
    <a
      href="#contenido"
      class="btn btn-primary fixed top-2 left-2 z-[1300] -translate-y-20 focus:translate-y-0"
      (click)="skip($event)"
      >Saltar al contenido</a
    >
    <div class="md:pl-24">
      <aside
        class="rail fixed inset-x-0 bottom-0 z-50 flex pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-24 md:flex-col md:py-4"
      >
        <a routerLink="/" class="mb-5 hidden justify-center md:flex" aria-label="Mowapp, ir al panel">
          <svg width="44" height="44" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="#2b9b63" d="M2 3l15-1-2 13-13 3z" />
            <path fill="#f2c91b" d="M19 2l11 2v14l-13-3z" />
            <path fill="#8a78f0" d="M2 20l13-3 3 13H3z" />
            <path fill="#d9607f" d="M17 17l13 3-1 9-9 1z" />
          </svg>
        </a>
        <nav class="flex w-full justify-around md:flex-col md:gap-1" aria-label="Principal">
          @for (l of links; track l.path) {
            <a
              [routerLink]="l.path"
              routerLinkActive="on"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: l.path === '/' }"
              class="item flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-semibold"
            >
              <span class="patch"></span>
              <mw-icon [name]="l.icon" [size]="22" />
              <span class="narrow">{{ l.label }}</span>
            </a>
          }
        </nav>
        <div class="mt-auto hidden flex-col items-center gap-1 md:flex">
          <button
            class="grid size-12 place-items-center"
            aria-label="Buscar (Ctrl K)"
            title="Buscar (Ctrl K)"
            (click)="palette.open()"
          >
            <mw-icon name="search" [size]="22" />
          </button>
          <button
            class="grid size-12 place-items-center"
            [attr.aria-label]="themeLabel()"
            [title]="themeLabel()"
            (click)="theme.toggle()"
          >
            <mw-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="22" />
          </button>
        </div>
      </aside>
      <div class="flex justify-end gap-1 px-3 pt-2 md:hidden">
        <button class="btn btn-icon" aria-label="Buscar" (click)="palette.open()">
          <mw-icon name="search" />
        </button>
        <button class="btn btn-icon" [attr.aria-label]="themeLabel()" (click)="theme.toggle()">
          <mw-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
        </button>
      </div>
      <main id="contenido" tabindex="-1" class="min-h-dvh px-3 pb-28 outline-none md:px-6 md:pt-6 md:pb-10">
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
  protected readonly links: { path: string; label: string; icon: IconName }[] = [
    { path: '/', label: 'Panel', icon: 'panel' },
    { path: '/parcelas', label: 'Parcelas', icon: 'plots' },
    { path: '/labores', label: 'Labores', icon: 'work' },
    { path: '/sistema', label: 'Sistema', icon: 'system' },
  ];

  protected themeLabel() {
    return this.theme.theme() === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo noche';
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
