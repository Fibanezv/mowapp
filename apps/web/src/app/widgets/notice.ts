import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { NoticeKind, NoticeView } from '@mowapp/shared';
import { dayDiff, longDate } from '../core/format';
import { Notices } from '../core/notices';
import { NOTICE_GROUPS } from '../core/notice-places';
import { Icon, type IconName } from '../ui/icon';
import { Tag } from '../ui/tag';

/** Lo que se nombra de un aviso que junta varias cosas. */
const TOP = 4;

const ICONS: Record<NoticeKind, IconName> = {
  task: 'agenda',
  plot: 'plot',
  planting: 'crop',
  crop: 'crop',
  campaign: 'repeat',
  harvest: 'harvest',
  incident: 'alert',
  item: 'product',
  stock: 'stock',
  expiry: 'today',
  lot: 'orders',
  payment: 'payments',
  order: 'sales',
  customer: 'customers',
  price: 'work',
  purchase: 'truck',
  supplier: 'truck',
  member: 'team',
  welcome: 'list',
  update: 'system',
};

/**
 * Un aviso: de qué es, desde cuándo está y a dónde lleva. Arriba a la derecha, si falta hacerlo o ya está; los que
 * solo informan no llevan estado.
 */
@Component({
  selector: 'mw-notice',
  imports: [Icon, RouterLink, Tag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex items-start gap-x-3',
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
      [class]="notice().state === 'pending' ? 'bg-(--sand) text-(--on-sand)' : 'bg-accent text-on-accent'"
      aria-hidden="true"
      ><mw-icon [name]="icon()" [size]="20"
    /></span>
    <div class="min-w-0 flex-1 leading-snug">
      <div class="flex items-start gap-x-3">
        <h3 class="min-w-0 flex-1 py-0.5" [class]="notice().read ? 'font-medium' : 'font-semibold'">
          <!-- Sin leer: punto, fondo y negrita, además del texto. -->
          @if (!notice().read) {
            <span class="bg-danger mr-1.5 inline-block size-2.5 rounded-full"
              ><span class="sr-only">Sin leer</span></span
            >
          }
          @if (target(); as to) {
            <a class="underline-offset-4 hover:underline" [routerLink]="to" (click)="follow()">{{
              notice().title
            }}</a>
          } @else {
            {{ notice().title }}
          }
        </h3>
        @if (notice().state; as state) {
          <mw-tag class="shrink-0" [tone]="state === 'done' ? 'ok' : 'wait'">{{
            state === 'done' ? 'Completado' : 'Pendiente'
          }}</mw-tag>
        }
      </div>
      <p class="text-ink-2 text-sm">{{ notice().text }}</p>
      @if (brief()) {
        <p class="text-ink-2 mt-0.5 flex gap-x-2 text-sm">
          <span class="font-medium">{{ place() }}</span>
          <span>{{ when() }}</span>
          @if (notice().urgent) {
            <span class="text-danger font-medium">Urgente</span>
          }
        </p>
      } @else if (details().length) {
        <ul class="mt-1 flex flex-wrap gap-x-5 text-sm" aria-label="Lo que falta">
          @for (d of details(); track d.label + $index) {
            <li>
              <a
                class="inline-flex min-h-9 items-center underline underline-offset-4 max-sm:min-h-11"
                [routerLink]="d.to"
                (click)="follow()"
                >{{ d.label }}</a
              >
            </li>
          }
          @if (hidden()) {
            <li>
              <button class="min-h-9 font-semibold max-sm:min-h-11" (click)="whole.set(true)">
                y {{ hidden() }} más
              </button>
            </li>
          }
        </ul>
      }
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
      @if (!brief()) {
        <div class="-mb-1.5 flex flex-wrap items-center gap-x-5 text-sm font-medium">
          <p class="text-ink-2 flex gap-x-2 font-normal">
            {{ when() }}
            @if (notice().urgent) {
              <span class="text-danger font-medium">Urgente</span>
            }
          </p>
          @for (l of links(); track l.label) {
            <a
              class="inline-flex min-h-9 items-center underline underline-offset-4 max-sm:min-h-11"
              [routerLink]="l.to"
              (click)="follow()"
              >{{ l.label }}</a
            >
          }
          @if (notice().state !== 'done') {
            <button
              class="text-ink-2 hover:text-ink inline-flex min-h-9 max-sm:min-h-11 items-center gap-1.5 sm:ml-auto"
              (click)="notices.mark([notice()], !notice().read)"
            >
              @if (!notice().read) {
                <mw-icon name="check" [size]="16" />
              }
              {{ notice().read ? 'Marcar como no leído' : 'Marcar como leído' }}
            </button>
          }
        </div>
      }
    </div>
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
  protected readonly place = computed(
    () => NOTICE_GROUPS.find((p) => p.sections.includes(this.notice().section))!.label,
  );
  /** Lo completado puede haberse borrado: ya no lleva a ningún sitio. */
  protected readonly links = computed(() =>
    this.notice().state === 'done'
      ? []
      : this.notice().links.map((l) => ({ label: l.label, to: this.router.parseUrl(l.to) })),
  );
  protected readonly whole = signal(false);
  protected readonly details = computed(() => {
    const { state, details } = this.notice();
    if (state === 'done') return [];
    return (this.whole() ? details : details.slice(0, TOP)).map((d) => ({
      label: d.label,
      to: this.router.parseUrl(d.to),
    }));
  });
  protected readonly hidden = computed(() =>
    this.whole() || this.notice().state === 'done' ? 0 : Math.max(0, this.notice().details.length - TOP),
  );
  private readonly main = computed(() =>
    this.notice().state === 'done' ? null : (this.notice().links[0]?.to ?? null),
  );
  protected readonly target = computed(() => {
    const link = this.main() ?? (this.brief() ? '/avisos' : null);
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
    if (this.main() || !this.brief()) void this.notices.mark([this.notice()]);
    this.followed.emit();
  }
}
