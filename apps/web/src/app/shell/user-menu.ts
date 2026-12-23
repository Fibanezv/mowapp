import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROLE_LABELS } from '@mowapp/shared';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';

/** Quién ha entrado y accesos a su cuenta. */
@Component({
  selector: 'mw-user-menu',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:pointerdown)': 'outside($event)',
    '(keydown.escape)': 'close(true)',
    '(focusout)': 'left($event)',
  },
  template: `
    <button
      #trigger
      class="rounded-plot hover:bg-sunken flex min-h-11 items-center gap-2.5 px-1 text-left leading-tight md:pr-2"
      aria-controls="menu-cuenta"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Cuenta de ' + user()?.name"
      (click)="open.set(!open())"
    >
      <span
        class="bg-accent text-on-accent grid size-9 place-items-center rounded-full text-sm font-semibold"
        aria-hidden="true"
        >{{ initials() }}</span
      >
      <span class="hidden max-w-44 truncate font-medium lg:block">{{ user()?.name }}</span>
      <mw-icon class="hidden rotate-90 md:block" name="right" [size]="16" />
    </button>
    @if (open()) {
      <div
        id="menu-cuenta"
        class="panel absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] shadow-lg"
      >
        <div class="border-line border-b px-4 py-3 leading-snug">
          <p class="font-semibold">{{ user()?.name }}</p>
          <p class="text-ink-2 text-sm break-words">{{ user()?.email }}</p>
          <p class="mt-2 text-sm">{{ role() }} en {{ session.view()?.organization?.name }}</p>
        </div>
        <ul class="p-1.5">
          @for (l of links; track l.path) {
            <li>
              <a
                class="rounded-plot hover:bg-sunken flex min-h-11 items-center gap-3 px-2.5"
                [routerLink]="l.path"
                (click)="close()"
                ><mw-icon [name]="l.icon" />{{ l.label }}</a
              >
            </li>
          }
          <li>
            <button
              class="rounded-plot hover:bg-sunken flex min-h-11 w-full items-center gap-3 px-2.5"
              (click)="session.exit()"
            >
              <mw-icon name="exit" />Cerrar sesión
            </button>
          </li>
        </ul>
      </div>
    }
  `,
})
export class UserMenu {
  protected readonly session = inject(Session);
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  protected readonly open = signal(false);
  protected readonly user = computed(() => this.session.view()?.user);
  protected readonly role = computed(() => ROLE_LABELS[this.session.view()?.role ?? 'viewer']);
  protected readonly initials = computed(() => {
    const words = (this.user()?.name ?? '').split(/\s+/).filter(Boolean);
    return words
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('');
  });
  protected readonly links = [
    { path: '/cuenta', label: 'Mi cuenta', icon: 'person' },
    { path: '/empresa', label: 'Datos de la empresa', icon: 'company' },
  ] as const;

  protected close(refocus = false) {
    if (refocus && this.open()) this.trigger().nativeElement.focus();
    this.open.set(false);
  }
  private inside(target: EventTarget | null) {
    const host = this.trigger().nativeElement.parentElement!;
    return target instanceof Node && host.contains(target);
  }
  protected outside(e: Event) {
    if (this.open() && !this.inside(e.target)) this.close();
  }
  /** Al salir con el tabulador se cierra. */
  protected left(e: FocusEvent) {
    if (e.relatedTarget && !this.inside(e.relatedTarget)) this.close();
  }
}
