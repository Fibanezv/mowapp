import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { type Figures, isLow, type ItemView, type OrderView, type Page } from '@mowapp/shared';
import { eur, num, todayIso } from '../core/format';
import { cents } from '../core/place';
import { live } from '../core/records';
import { Session } from '../core/session';
import { TONE } from '../core/tones';
import { Icon, type IconName } from '../ui/icon';

interface Fact {
  label: string;
  value: string;
  note: string;
  warn?: boolean;
  icon: IconName;
  tone: string;
  link: string;
  query?: Params;
}

/** Una fila con lo que conviene saber al entrar. Las ventas, solo a quien puede verlas. */
@Component({
  selector: 'mw-overview',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel block overflow-hidden', role: 'region', 'aria-label': 'Lo importante' },
  template: `<ul class="-mt-px -ml-px flex flex-wrap">
    @for (f of facts(); track f.label) {
      <li class="border-line min-w-0 flex-1 basis-[calc(50%-1px)] border-t border-l lg:basis-0">
        <a
          class="group flex h-full items-center gap-3 px-4 py-2.5"
          [routerLink]="f.link"
          [queryParams]="f.query"
        >
          <i class="tint grid size-8 shrink-0 place-items-center rounded-md" [style.--tint]="f.tone"
            ><mw-icon [name]="f.icon" [size]="18"
          /></i>
          <span class="min-w-0 leading-snug"
            ><span class="text-ink-2 block text-sm underline-offset-4 group-hover:underline">{{
              f.label
            }}</span
            ><span class="flex flex-wrap items-baseline gap-x-2"
              ><span class="figure text-lg whitespace-nowrap">{{ f.value }}</span
              ><span class="text-sm" [class]="f.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                f.note
              }}</span></span
            ></span
          >
        </a>
      </li>
    }
  </ul>`,
})
export class Overview {
  /** `null` mientras se cargan. */
  readonly figures = input.required<Figures | null>();
  private readonly session = inject(Session);
  /** Lo confirmado que falta por llevar. */
  private readonly orders = live<Page<OrderView>>(() =>
    this.session.can('sales.view') ? '/api/v1/orders?status=confirmed&pageSize=100' : undefined,
  );
  private readonly items = live<ItemView[]>(() => '/api/v1/items');

  protected readonly facts = computed((): Fact[] => {
    const all = this.figures();
    const month = todayIso().slice(0, 7);
    const low = this.items.hasValue() ? this.items.value().filter(isLow).length : null;
    const waiting = this.orders.hasValue() ? this.orders.value().total : null;
    return [
      ...(all?.sales
        ? [
            {
              label: 'Ventas del mes',
              value: eur(cents(all.sales.filter((s) => s.month === month))),
              note: '',
              icon: 'sales' as const,
              tone: TONE.sales,
              link: '/ventas',
            },
          ]
        : []),
      ...(all?.owed
        ? [
            {
              label: 'Por cobrar',
              value: eur(all.owed.pendingCents),
              note: all.owed.overdueCents ? `${eur(all.owed.overdueCents)} vencidos` : '',
              warn: true,
              icon: 'payments' as const,
              tone: TONE.material,
              link: '/ventas/pedidos',
              query: { payment: all.owed.overdueCents ? 'overdue' : 'pending' },
            },
          ]
        : []),
      ...(this.session.can('sales.view')
        ? [
            {
              label: 'Por entregar',
              value: waiting === null ? '…' : num(waiting),
              note: waiting === null ? '' : waiting === 1 ? 'pedido' : 'pedidos',
              icon: 'truck' as const,
              tone: TONE.water,
              link: '/ventas/pedidos',
              query: { status: 'confirmed' },
            },
          ]
        : []),
      {
        label: 'Bajo mínimo',
        value: low === null ? '…' : num(low),
        note: low === null ? '' : low === 1 ? 'artículo' : 'artículos',
        icon: 'stock',
        tone: TONE.harvest,
        link: '/almacen',
      },
    ];
  });
}
