import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { NoticeKind, NoticeView } from '@mowapp/shared';
import { dayDiff, longDate } from '../core/format';
import { Notices } from '../core/notices';
import { Icon, type IconName } from '../ui/icon';

const ICONS: Record<NoticeKind, IconName> = {
  task: 'agenda',
  stock: 'stock',
  expiry: 'today',
  payment: 'payments',
  incident: 'alert',
  welcome: 'list',
  update: 'system',
};

/** Un aviso: de qué es, si se ha leído, desde cuándo está y a dónde lleva. */
@Component({
  selector: 'mw-notice',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-wrap items-start gap-x-3 sm:flex-nowrap',
    '[class.unread]': '!notice().read',
  },
  styles: `
    :host(.unread) {
      background: color-mix(in oklab, var(--accent) 45%, var(--surface));
    }
  `,
  template: `
    <span
      class="grid size-9 shrink-0 place-items-center rounded-md"
      [class]="notice().source === 'daily' ? 'bg-(--sand) text-(--on-sand)' : 'bg-accent text-on-accent'"
      aria-hidden="true"
      ><mw-icon [name]="icon()" [size]="20"
    /></span>
    <div class="min-w-0 flex-1 leading-snug">
      <p class="text-ink-2 flex flex-wrap items-center gap-x-2 text-sm">
        <span class="font-medium">{{ notice().source === 'daily' ? 'Aviso' : 'Mowapp' }}</span>
        <span>{{ when() }}</span>
        @if (notice().urgent) {
          <span class="text-danger font-medium">Urgente</span>
        }
      </p>
      <h3 [class]="notice().read ? 'font-medium' : 'font-semibold'">
        @if (target(); as to) {
          <a class="underline-offset-4 hover:underline" [routerLink]="to" (click)="follow()">{{
            notice().title
          }}</a>
        } @else {
          {{ notice().title }}
        }
      </h3>
      <p class="text-ink-2 text-sm">{{ notice().text }}</p>
      @if (notice().steps.length) {
        @if (brief()) {
          <p class="mt-1 text-sm font-medium">{{ progress() }}</p>
        } @else {
          <p class="mt-3 text-sm font-medium">{{ progress() }}</p>
          <ul class="mt-1 max-w-xl" aria-label="Pasos">
            @for (s of notice().steps; track s.title) {
              <li class="border-line border-t">
                <a
                  class="group flex min-h-11 items-center gap-3 py-1.5"
                  [routerLink]="s.link"
                  (click)="follow()"
                >
                  <span
                    class="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]"
                    [class]="s.done ? 'bg-primary border-primary text-on-primary' : 'border-ink-2'"
                    aria-hidden="true"
                  >
                    @if (s.done) {
                      <mw-icon name="check" [size]="13" />
                    }
                  </span>
                  <span
                    class="min-w-0 flex-1 underline-offset-4 group-hover:underline"
                    [class]="s.done ? 'text-ink-2' : 'font-medium'"
                    >{{ s.title }}<span class="sr-only">{{ s.done ? ', hecho' : ', pendiente' }}</span></span
                  >
                  <mw-icon class="text-ink-2" name="right" [size]="16" />
                </a>
              </li>
            }
          </ul>
        }
      }
    </div>
    <!-- Sin leer: punto, fondo y negrita, además del texto. -->
    @if (!notice().read) {
      <span class="bg-danger mt-1.5 size-2.5 shrink-0 rounded-full sm:order-last"
        ><span class="sr-only">Sin leer</span></span
      >
    }
    @if (!brief()) {
      <div
        class="flex flex-wrap gap-x-4 text-sm font-medium max-sm:w-full max-sm:pl-12 sm:shrink-0 sm:gap-x-5"
      >
        @if (target() && notice().action) {
          <a
            class="inline-flex min-h-11 items-center underline underline-offset-4"
            [routerLink]="target()"
            (click)="follow()"
            >{{ notice().action }}</a
          >
        }
        <button
          class="text-ink-2 hover:text-ink inline-flex min-h-11 items-center gap-1.5"
          (click)="notices.mark([notice()], !notice().read)"
        >
          @if (notice().read) {
            <span>Marcar <span class="max-sm:sr-only">como </span>no leído</span>
          } @else {
            <mw-icon name="check" [size]="16" /><span
              >Marcar <span class="max-sm:sr-only">como </span>leído</span
            >
          }
        </button>
      </div>
    }
  `,
})
export class Notice {
  readonly notice = input.required<NoticeView>();
  /** En la campana: sin botones ni pasos, y todo él lleva a algún sitio. */
  readonly brief = input(false, { transform: booleanAttribute });
  readonly followed = output();
  protected readonly notices = inject(Notices);
  private readonly router = inject(Router);
  protected readonly icon = computed(() => ICONS[this.notice().kind]);
  protected readonly target = computed(() => {
    const link = this.notice().link ?? (this.brief() ? '/avisos' : null);
    return link ? this.router.parseUrl(link) : null;
  });
  protected readonly progress = computed(() => {
    const { steps } = this.notice();
    const done = steps.filter((s) => s.done).length;
    return done === steps.length ? 'Todo hecho' : `${done} de ${steps.length} hechos`;
  });
  protected readonly when = computed(() => {
    const days = -dayDiff(this.notice().date);
    if (days <= 0) return 'Hoy';
    return days === 1 ? 'Ayer' : days < 7 ? `Hace ${days} días` : longDate(this.notice().date);
  });

  protected follow() {
    // Lo que se abre en su página se marca allí, a la vista.
    if (this.notice().link || !this.brief()) void this.notices.mark([this.notice()]);
    this.followed.emit();
  }
}
