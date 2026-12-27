import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  CostSummary,
  CustomerView,
  ItemView,
  MemberView,
  OrderFigures,
  SupplierFigures,
  SupplierView,
} from '@mowapp/shared';
import { TONE } from '../core/tones';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { dayDiff, eur, num, todayIso } from '../core/format';
import { goodsOf } from '../core/parts';
import { cents } from '../core/place';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear, type Month, monthly } from '../core/series';
import { Session } from '../core/session';
import { cardColumns } from '../core/stock';
import { Goods } from '../ui/goods';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { MiniBars } from '../ui/mini-bars';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { COMPANY_TABS, Tabs } from '../ui/tabs';
import { Metrics } from '../widgets/metrics';
import { SalesMetrics } from '../widgets/sales-metrics';
import { Owed } from './owed-tile';
import { PageTitle } from '../shell/page-title';

interface Access {
  label: string;
  value: string;
  note: string;
  warn?: boolean;
  link: string;
}
const SACKS = ['Abono', 'Semilla'].map((name) => ({
  name,
  category: 'insumo' as const,
  unit: 'kg',
  crop: null,
}));

/** La empresa de un vistazo: entradas a sus páginas, ventas, costes y resultado, y lo que falta por cobrar. */
@Component({
  selector: 'mw-company-summary',
  imports: [
    Goods,
    Icon,
    Initials,
    Metrics,
    MiniBars,
    Owed,
    PageTitle,
    RouterLink,
    SalesMetrics,
    Scene,
    State,
    Tabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Empresa</h1></header>
    <mw-tabs label="Empresa" [tabs]="tabs" />
    @if (year.shown(); as y) {
      <nav class="mb-4 grid grid-cols-2 gap-4" [class]="columns()" aria-label="Páginas de Empresa">
        @for (a of accesses(); track a.link) {
          <a
            class="panel group flex min-w-0 flex-col overflow-hidden odd:last:max-xl:col-span-2"
            [routerLink]="a.link"
          >
            <span class="border-line flex h-24 items-stretch border-b bg-(--land) sm:h-28" aria-hidden="true">
              @switch (a.link) {
                @case ('/costes') {
                  @if (some(costs())) {
                    <mw-mini-bars class="min-w-0 flex-1" [color]="tone.costs" [months]="costs()" />
                  } @else {
                    <mw-scene class="min-w-0 flex-1" fill name="costs" />
                  }
                }
                @case ('/ventas') {
                  @if (some(sales())) {
                    <mw-mini-bars class="min-w-0 flex-1" [months]="sales()" />
                  } @else {
                    <mw-scene class="min-w-0 flex-1" fill name="orders" />
                  }
                }
                @case ('/proveedores') {
                  @for (g of bought(); track g.name) {
                    <mw-goods class="min-w-0 flex-1" [item]="g" />
                  }
                }
                @case ('/clientes') {
                  @for (g of sold(); track g.name) {
                    <mw-goods class="min-w-0 flex-1" [item]="g" />
                  } @empty {
                    @if (items.hasValue()) {
                      <mw-scene class="min-w-0 flex-1" fill name="customers" />
                    }
                  }
                }
                @default {
                  <span class="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-3">
                    @for (m of people().slice(0, 4); track m.id) {
                      <mw-initials
                        class="border-line bg-surface! text-ink! size-11 rounded-full border"
                        [name]="m.name"
                      />
                    }
                  </span>
                }
              }
            </span>
            <span class="flex flex-1 items-center gap-2 px-4 py-3">
              <span class="min-w-0 flex-1 leading-snug"
                ><span class="block font-semibold underline-offset-4 group-hover:underline">{{
                  a.label
                }}</span
                ><span class="figure block text-2xl whitespace-nowrap">{{ a.value }}</span
                ><span class="block text-sm" [class]="a.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                  a.note
                }}</span></span
              >
              <mw-icon class="text-ink-2 max-sm:hidden" name="right" [size]="18" />
            </span>
          </a>
        }
      </nav>
      @if (seesCosts) {
        <mw-metrics
          show="accounts"
          class="mb-4"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
          [farmId]="farmId() ?? ''"
          [plotId]="plotId() ?? ''"
        />
      } @else {
        <mw-sales-metrics
          class="mb-4"
          [customers]="customers.hasValue() ? customers.value() : []"
          [customerId]="customerId() ?? ''"
          [from]="from() ?? ''"
          [to]="to() ?? ''"
        />
      }
      <div class="grid items-start gap-4">
        <mw-owed
          [owed]="y.owed ?? { pendingCents: 0, overdueCents: 0 }"
          [customers]="customers.hasValue() ? customers.value() : []"
        />
      </div>
    } @else if (year.failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="year.retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class CompanySummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly customerId = input<string>();
  private readonly session = inject(Session);
  private readonly farm = inject(Farm);
  protected readonly tabs = COMPANY_TABS;
  protected readonly tone = TONE;
  /** Quien lleva los costes ve también las ventas. */
  protected readonly seesCosts = this.session.can('costs.manage');
  private readonly seesTeam = this.session.can('team.manage');
  private readonly ifCosts = (url: string) => () => (this.seesCosts ? url : undefined);

  protected readonly year = figures(() => lastYear(todayIso()));
  protected readonly customers = live<CustomerView[]>(() => '/api/v1/customers');
  private readonly suppliers = live<SupplierView[]>(this.ifCosts('/api/v1/suppliers'));
  private readonly members = live<MemberView[]>(() => (this.seesTeam ? '/api/v1/team' : undefined));
  protected readonly items = live<ItemView[]>(() => '/api/v1/items');
  private readonly orders = ranged<OrderFigures>('/api/v1/orders/figures', () => lastYear(todayIso()));
  private readonly supplies = ranged<SupplierFigures>('/api/v1/suppliers/figures', () =>
    this.seesCosts ? lastYear(todayIso()) : null,
  );
  private readonly summary = ranged<CostSummary>('/api/v1/costs', () =>
    this.seesCosts ? lastYear(todayIso()) : null,
  );

  protected readonly some = (months: Month[]) => months.some((m) => m.value > 0);
  protected readonly costs = computed(() => {
    const y = this.year.shown()!;
    return monthly(y.costs ?? [], y.range, (c) => c.cents);
  });
  protected readonly sales = computed(() => {
    const y = this.year.shown()!;
    return monthly(y.sales ?? [], y.range, (s) => s.paidCents + s.pendingCents);
  });
  private readonly known = computed(() => (this.items.hasValue() ? this.items.value() : []));
  protected readonly bought = computed(() => {
    const goods = goodsOf(this.supplies.shown()?.data.things ?? [], this.known(), 'insumo');
    return goods.length ? goods : SACKS;
  });
  protected readonly sold = computed(() => {
    const goods = goodsOf(this.orders.shown()?.data.products ?? [], this.known(), 'cosecha');
    return goods.length
      ? goods
      : this.known()
          .filter((i) => i.category === 'cosecha')
          .slice(0, 3);
  });
  protected readonly people = computed(() =>
    this.members.hasValue() ? this.members.value().filter((m) => m.active) : [],
  );
  protected readonly columns = computed(() => cardColumns(this.accesses().length));

  protected readonly accesses = computed<Access[]>(() => {
    const y = this.year.shown()!;
    const owing = this.customers.hasValue()
      ? this.customers.value().filter((c) => c.soldCents > c.paidCents).length
      : 0;
    const late = (this.farm.data()?.tasks ?? []).filter(
      (t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0,
    ).length;
    const supplied = this.supplies.shown()?.data.months ?? [];
    const overdue = y.owed?.overdueCents ?? 0;
    return [
      ...(this.seesCosts
        ? [
            {
              label: 'Costes',
              value: eur((y.costs ?? []).reduce((s, c) => s + c.cents, 0)),
              note: 'En 12 meses',
              link: '/costes',
            },
            {
              label: 'Proveedores',
              value: this.suppliers.hasValue() ? num(this.suppliers.value().length) : '–',
              note: `${eur(supplied.reduce((s, m) => s + m.boughtCents + m.spentCents, 0))} en 12 meses`,
              link: '/proveedores',
            },
          ]
        : []),
      { label: 'Ventas', value: eur(cents(y.sales ?? [])), note: 'En 12 meses', link: '/ventas' },
      {
        label: 'Clientes',
        value: this.customers.hasValue() ? num(this.customers.value().length) : '–',
        note: overdue
          ? `${eur(overdue)} vencidos`
          : owing
            ? `${num(owing)} con pagos pendientes`
            : 'Todo cobrado',
        warn: overdue > 0,
        link: '/clientes',
      },
      ...(this.seesTeam
        ? [
            {
              label: 'Equipo',
              value: this.members.hasValue() ? num(this.people().length) : '–',
              note: late
                ? `${num(late)} ${late === 1 ? 'tarea atrasada' : 'tareas atrasadas'}`
                : 'Con acceso',
              warn: late > 0,
              link: '/equipo',
            },
          ]
        : []),
    ];
  });
}
