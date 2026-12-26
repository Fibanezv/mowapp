import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { CustomerView, OrderFigures, OrderView, Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, todayIso } from '../core/format';
import { amountOf, sums } from '../core/parts';
import { cents, within } from '../core/place';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { SALES_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { SalesMetrics } from '../widgets/sales-metrics';
import { Checks, deliveryChecks, overdueChecks } from './checks';
import { Owed } from './owed-tile';
import { SalesEditors } from './sales-editors';
import { PageTitle } from '../shell/page-title';

/** Lo vendido por meses, por productos y por finca, y lo que falta por cobrar. */
@Component({
  selector: 'mw-sales-summary',
  imports: [Amounts, Checks, Icon, Owed, PageTitle, SalesMetrics, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Ventas</h1>
      @if (session.can('sales.manage')) {
        <button class="btn btn-primary" (click)="editors.order()"><mw-icon name="plus" />Nuevo pedido</button>
      }
    </header>
    <mw-tabs label="Ventas" [tabs]="tabs" />
    <mw-sales-metrics
      class="mb-4"
      [customers]="customers.hasValue() ? customers.value() : []"
      [customerId]="customerId() ?? ''"
      [from]="from() ?? ''"
      [to]="to() ?? ''"
    />
    @if (year.shown(); as y) {
      <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
        <div class="grid min-w-0 gap-4">
          <mw-tile title="Productos vendidos" note="Últimos 12 meses">
            @if (products().length) {
              <mw-amounts [items]="products()" />
            } @else {
              <p class="text-ink-2">Sin ventas en los últimos 12 meses.</p>
            }
          </mw-tile>
          @if (farm.many() && farms().length) {
            <mw-tile title="Por finca" note="Últimos 12 meses">
              <mw-amounts [items]="farms()" />
              <p class="text-ink-2 mt-4 text-sm">
                Una venta es de la finca donde se cosechó el lote vendido. Lo que se vende sin lote va en
                «Otras ventas».
              </p>
            </mw-tile>
          }
        </div>
        <div class="grid min-w-0 gap-4">
          <mw-owed
            [owed]="y.owed ?? { pendingCents: 0, overdueCents: 0 }"
            [customers]="customers.hasValue() ? customers.value() : []"
          />
          <mw-checks [checks]="checks()" />
        </div>
      </div>
    } @else if (year.failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las ventas"
        action="Reintentar"
        (act)="year.retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class SalesSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly customerId = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(SalesEditors);
  protected readonly farm = inject(Farm);
  protected readonly tabs = SALES_TABS;
  protected readonly customers = live<CustomerView[]>(() => '/api/v1/customers');
  private readonly late = live<Page<OrderView>>(() => '/api/v1/orders?payment=overdue&sort=due&pageSize=100');
  private readonly waiting = live<Page<OrderView>>(
    () => '/api/v1/orders?status=confirmed&sort=date&pageSize=100',
  );
  protected readonly year = figures(() => lastYear(todayIso()));
  private readonly orders = ranged<OrderFigures>('/api/v1/orders/figures', () => lastYear(todayIso()));
  protected readonly products = computed(() => {
    const rows = this.orders.shown()?.data.products ?? [];
    return sums(
      rows,
      (p) => p.name,
      (p) => p.cents,
    )
      .slice(0, 8)
      .map((p) => ({ ...p, text: eur(p.value), detail: amountOf(rows.filter((r) => r.name === p.name)) }));
  });
  protected readonly farms = computed(() => {
    const sales = this.year.shown()?.sales ?? [];
    const farms = this.farm
      .sites()
      .map((s) => ({ name: s.name, value: cents(within(sales, { farmId: s.id })) }));
    const rest = cents(sales) - farms.reduce((sum, f) => sum + f.value, 0);
    return [...farms, { name: 'Otras ventas', value: rest }]
      .filter((f) => f.value)
      .sort((a, b) => b.value - a.value)
      .map((f) => ({ ...f, text: eur(f.value) }));
  });
  protected readonly checks = computed(() => [
    ...overdueChecks(this.late.hasValue() ? this.late.value().items : []),
    ...deliveryChecks(this.waiting.hasValue() ? this.waiting.value().items : []),
  ]);
}
