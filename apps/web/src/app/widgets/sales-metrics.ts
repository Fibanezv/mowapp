import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { OrderFigures } from '@mowapp/shared';
import { eur, num, todayIso } from '../core/format';
import { asBefore, add, simpleCard, spanText, versus, yearBefore } from '../core/metric';
import { share, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { lastYear, monthly, readPeriod } from '../core/series';
import { PALE, TONE } from '../core/tones';
import type { MetricCard } from '../ui/metric-cards';
import { MetricBlock } from './metric-block';

const count = (n: number) => num(n, 0);
const orders = (n: number) => `${num(n, 0)} ${n === 1 ? 'pedido' : 'pedidos'}`;

/** Ventas, pedidos y cobro de todos los clientes o de uno. Es el mismo bloque en Ventas, en Clientes y en cada ficha. */
@Component({
  selector: 'mw-sales-metrics',
  imports: [MetricBlock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<mw-metric-block
    title="Pedidos y ventas"
    label="Cliente"
    all="Todos los clientes"
    param="customerId"
    [info]="info()"
    [options]="fixed() ? [] : customers()"
    [chosen]="customerId()"
    [from]="from()"
    [to]="to()"
    [cards]="cards()"
    [ready]="!!data.shown()"
    [failed]="data.failed()"
    (retry)="data.retry()"
  />`,
})
export class SalesMetrics {
  readonly customers = input<{ id: string; name: string }[]>([]);
  readonly customerId = input('');
  /** Por qué se reparten las ventas. Con un cliente elegido, por productos. */
  readonly by = input<'product' | 'customer'>('product');
  /** El cliente es el de la página. */
  readonly fixed = input(false, { transform: booleanAttribute });
  readonly from = input('');
  readonly to = input('');
  protected readonly data = ranged<OrderFigures>(
    '/api/v1/orders/figures',
    () => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()),
  );
  private readonly before = ranged<OrderFigures>('/api/v1/orders/figures', () =>
    yearBefore(readPeriod(this.from(), this.to()) ?? lastYear(todayIso())),
  );
  protected readonly info = computed(() => {
    const range = this.data.shown()?.range;
    const name = this.fixed()
      ? ''
      : (this.customers().find((c) => c.id === this.customerId())?.name ?? 'Todos los clientes');
    return range ? spanText(name, range) : name;
  });

  protected readonly cards = computed<MetricCard[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { data, range } = shown;
    const one = this.customerId();
    const own = data.orders.filter((o) => !one || o.customerId === one);
    const old = this.before.shown();
    const prior = asBefore(old, range) ? old!.data.orders.filter((o) => !one || o.customerId === one) : [];
    const products = data.products.filter((p) => !one || p.customerId === one);
    const go = one
      ? { link: `/clientes/${one}/pedidos`, query: {} }
      : { link: '/ventas/pedidos', query: { ...range } };
    const byCustomer = (amount: (o: (typeof own)[number]) => number, write: (n: number) => string) =>
      one
        ? []
        : share(
            sums(own, (o) => o.customer, amount),
            write,
          );
    const [paid, pending] = [
      monthly(own, range, (o) => o.paidCents),
      monthly(own, range, (o) => o.pendingCents),
    ];
    const sales: MetricCard = {
      title: 'Ventas',
      icon: 'sales',
      total: eur(add(paid) + add(pending)),
      note: '',
      legend: [
        { label: 'Cobrado', text: eur(add(paid)), fill: TONE.sales, edge: TONE.sales },
        { label: 'Pendiente', text: eur(add(pending)), fill: PALE, edge: TONE.sales },
      ],
      months: paid,
      extra: pending,
      beside: [],
      color: TONE.sales,
      before: versus(
        add(paid) + add(pending),
        prior.reduce((s, o) => s + o.paidCents + o.pendingCents, 0),
        eur,
      ),
      none: 'Sin ventas.',
      describe: (cashed, due) => `Cobrado ${eur(cashed)}\nPendiente ${eur(due)}`,
      parts:
        one || this.by() === 'product'
          ? share(
              sums(
                products,
                (p) => p.name,
                (p) => p.cents,
              ),
              eur,
            )
          : byCustomer((o) => o.paidCents + o.pendingCents, eur),
      ...go,
    };
    const placed = simpleCard(
      own,
      range,
      (o) => o.orders,
      count,
      {
        describe: orders,
        title: 'Pedidos',
        icon: 'orders',
        color: TONE.harvest,
        none: 'Sin pedidos.',
        parts: byCustomer((o) => o.orders, count),
        ...go,
      },
      prior,
    );
    return [
      sales,
      placed,
      this.by() === 'customer' && !one ? this.owed(own, range) : this.mean(own, prior, range, go),
    ];
  });

  /** Lo que falta por cobrar de los pedidos de cada mes. */
  private owed(own: OrderFigures['orders'], range: { from: string; to: string }) {
    return simpleCard(own, range, (o) => o.pendingCents, eur, {
      title: 'Pendiente de cobro',
      icon: 'payments',
      color: TONE.material,
      none: 'Todo cobrado.',
      parts: share(
        sums(
          own,
          (o) => o.customer,
          (o) => o.pendingCents,
        ),
        eur,
      ),
      link: '/ventas/pedidos',
      query: { ...range, payment: 'pending' },
    });
  }
  private mean(
    own: OrderFigures['orders'],
    prior: OrderFigures['orders'],
    range: { from: string; to: string },
    go: Pick<MetricCard, 'link' | 'query'>,
  ): MetricCard {
    const cents = monthly(own, range, (o) => o.paidCents + o.pendingCents);
    const times = monthly(own, range, (o) => o.orders);
    const months = cents.map((m, i) => ({ ...m, value: m.value / (times[i]!.value || 1) }));
    const top = months.reduce((a, b) => (b.value > a.value ? b : a));
    const each = sums(
      own,
      (o) => o.customerId,
      (o) => o.paidCents + o.pendingCents,
    )
      .slice(0, 4)
      .map(({ name: id, value }) => {
        const rows = own.filter((o) => o.customerId === id);
        return { name: rows[0]!.customer, text: eur(value / rows.reduce((s, o) => s + o.orders, 0)) };
      });
    const mean = (rows: typeof own) =>
      rows.reduce((s, o) => s + o.paidCents + o.pendingCents, 0) /
      (rows.reduce((s, o) => s + o.orders, 0) || 1);
    return {
      title: 'Importe medio por pedido',
      icon: 'chart',
      total: eur(mean(own)),
      before: versus(mean(own), mean(prior), eur),
      note: top.value ? `Máximo en ${top.label}: ${eur(top.value)}` : 'Nada en estas fechas',
      legend: [],
      months,
      extra: [],
      beside: [],
      color: TONE.expense,
      none: 'Sin pedidos.',
      describe: eur,
      parts: this.customerId() ? [] : each,
      ...go,
    };
  }
}
