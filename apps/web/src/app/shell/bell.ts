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
import { Notices } from '../core/notices';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Notice } from '../widgets/notice';

/** Avisos que se enseñan sin salir de la página. */
const TOP = 5;

/** La campana de la cabecera: cuántos avisos hay sin leer, los primeros y el paso a su página. */
@Component({
  selector: 'mw-bell',
  imports: [Icon, Notice, RouterLink, State],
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
      class="btn btn-icon hover:bg-sunken relative"
      aria-controls="menu-avisos"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      title="Avisos"
      (click)="open.set(!open())"
    >
      <mw-icon name="bell" />
      @if (count()) {
        <span
          class="bg-danger text-surface border-surface absolute top-0 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 px-1 text-[11px] leading-none font-bold tabular-nums"
          aria-hidden="true"
          >{{ count() > 99 ? '99+' : count() }}</span
        >
      }
    </button>
    @if (open()) {
      <section
        id="menu-avisos"
        class="panel top-full right-0 flex max-h-[min(36rem,calc(100dvh-6rem))] flex-col overflow-hidden shadow-lg max-md:fixed max-md:inset-x-3 max-md:top-17 md:absolute md:mt-2 md:w-104"
        aria-labelledby="titulo-avisos"
      >
        <header class="border-line flex min-h-13 items-center justify-between gap-3 border-b px-4">
          <h2 id="titulo-avisos" class="title">Avisos</h2>
          @if (count()) {
            <button
              class="min-h-11 text-sm font-medium underline-offset-4 hover:underline"
              (click)="notices.mark(notices.unread())"
            >
              Marcar todos como leídos
            </button>
          }
        </header>
        @if (notices.list.hasValue()) {
          <ul class="min-h-0 overflow-y-auto" aria-label="Últimos avisos">
            @for (n of shown(); track n.id) {
              <li class="border-line border-b last:border-0">
                <mw-notice brief class="px-4 py-3" [notice]="n" (followed)="close()" />
              </li>
            }
          </ul>
        } @else {
          <mw-state
            class="p-4"
            [kind]="notices.list.status() === 'error' ? 'error' : 'loading'"
            title="No se han podido cargar los avisos"
            action="Reintentar"
            (act)="notices.list.reload()"
          />
        }
        <a
          class="border-line bg-sunken flex min-h-12 shrink-0 items-center justify-center border-t text-sm font-semibold underline-offset-4 hover:underline"
          routerLink="/avisos"
          (click)="close()"
          >Ver todos los avisos</a
        >
      </section>
    }
  `,
})
export class Bell {
  protected readonly notices = inject(Notices);
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  protected readonly open = signal(false);
  protected readonly count = computed(() => this.notices.unread().length);
  protected readonly label = computed(() =>
    this.count() ? `Avisos, ${this.count()} sin leer` : 'Avisos, todos leídos',
  );
  /** Primero lo que falta por leer y, después, lo que falta por hacer. */
  protected readonly shown = computed(() =>
    [
      ...this.notices.unread(),
      ...this.notices.pending().filter((n) => n.read),
      ...this.notices.all().filter((n) => n.read && n.state !== 'pending'),
    ].slice(0, TOP),
  );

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
