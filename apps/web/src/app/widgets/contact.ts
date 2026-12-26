import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon, type IconName } from '../ui/icon';

export interface Other {
  id: string;
  link: string[];
  name: string;
  detail: string;
  total: string;
}

/** Cómo hablar con un cliente o un proveedor y lo último que se ha hecho con él. */
@Component({
  selector: 'mw-contact',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel block p-5', role: 'region', '[attr.aria-label]': 'title()' },
  template: `
    <h2 class="title">{{ title() }}</h2>
    <a class="mb-2 inline-block py-1 underline underline-offset-4" [routerLink]="link()">{{
      party().name
    }}</a>
    <ul class="text-sm">
      @for (r of rows(); track r.text) {
        <li class="flex items-start gap-2.5 py-1">
          <mw-icon class="text-ink-2 mt-0.5" [name]="r.icon" [size]="16" />
          @if (r.href) {
            <a class="min-w-0 break-words underline-offset-4 hover:underline" [href]="r.href">{{ r.text }}</a>
          } @else {
            <span class="min-w-0 break-words">{{ r.text }}</span>
          }
        </li>
      } @empty {
        <li class="text-ink-2">Sin datos de contacto</li>
      }
    </ul>
    @if (others().length) {
      <h3 class="mt-4 mb-1 text-sm font-semibold">{{ othersTitle() }}</h3>
      <ul class="text-sm">
        @for (o of others(); track o.id) {
          <li class="border-line border-t">
            <a class="group flex min-h-11 items-center justify-between gap-3 py-1.5" [routerLink]="o.link"
              ><span class="min-w-0 leading-snug"
                ><span class="block font-medium underline-offset-4 group-hover:underline">{{ o.name }}</span
                ><span class="text-ink-2">{{ o.detail }}</span></span
              ><span class="whitespace-nowrap tabular-nums">{{ o.total }}</span></a
            >
          </li>
        }
      </ul>
    }
  `,
})
export class Contact {
  readonly title = input.required<string>();
  readonly party = input.required<{
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
  }>();
  readonly link = input.required<string[]>();
  readonly others = input<Other[]>([]);
  readonly othersTitle = input('');
  protected readonly rows = computed(() => {
    const { phone, email, address } = this.party();
    const rows: { icon: IconName; text: string | null; href?: string }[] = [
      { icon: 'phone', text: phone, href: `tel:${phone?.replace(/[^\d+]/g, '')}` },
      { icon: 'mail', text: email, href: `mailto:${email}` },
      { icon: 'farm', text: address },
    ];
    return rows.filter((r) => r.text);
  });
}
