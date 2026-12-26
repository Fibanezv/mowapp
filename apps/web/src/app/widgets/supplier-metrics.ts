import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { SupplierFigures } from '@mowapp/shared';
import { eur, num, todayIso } from '../core/format';
import { asBefore, add, simpleCard, spanText, versus, yearBefore } from '../core/metric';
import { share, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { lastYear, monthly, readPeriod } from '../core/series';
import { TONE } from '../core/tones';
import type { MetricCard } from '../ui/metric-cards';
import { MetricBlock } from './metric-block';

/** Compras y gastos de todos los proveedores o de uno. Es el mismo bloque en la sección y en cada ficha. */
@Component({
  selector: 'mw-supplier-metrics',
  imports: [MetricBlock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<mw-metric-block
    title="Compras y gastos"
    label="Proveedor"
    all="Todos los proveedores"
    param="supplierId"
    [info]="info()"
    [options]="fixed() ? [] : suppliers()"
    [chosen]="supplierId()"
    [from]="from()"
    [to]="to()"
    [cards]="cards()"
    [ready]="!!data.shown()"
    [failed]="data.failed()"
    (retry)="data.retry()"
  />`,
})
export class SupplierMetrics {
  readonly suppliers = input<{ id: string; name: string }[]>([]);
  readonly supplierId = input('');
  /** El proveedor es el de la página. */
  readonly fixed = input(false, { transform: booleanAttribute });
  readonly from = input('');
  readonly to = input('');
  protected readonly data = ranged<SupplierFigures>(
    '/api/v1/suppliers/figures',
    () => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()),
  );
  private readonly before = ranged<SupplierFigures>('/api/v1/suppliers/figures', () =>
    yearBefore(readPeriod(this.from(), this.to()) ?? lastYear(todayIso())),
  );
  protected readonly info = computed(() => {
    const range = this.data.shown()?.range;
    const name = this.fixed()
      ? ''
      : (this.suppliers().find((s) => s.id === this.supplierId())?.name ?? 'Todos los proveedores');
    return range ? spanText(name, range) : name;
  });

  protected readonly cards = computed<MetricCard[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { data, range } = shown;
    const one = this.supplierId();
    const own = data.months.filter((m) => !one || m.supplierId === one);
    const old = this.before.shown();
    const prior = asBefore(old, range) ? old!.data.months.filter((m) => !one || m.supplierId === one) : [];
    const things = data.things.filter((t) => !one || t.supplierId === one);
    const parts = (kind: 'compra' | 'gasto', amount: (m: (typeof own)[number]) => number) =>
      share(
        one
          ? sums(
              things.filter((t) => t.kind === kind),
              (t) => t.name,
              (t) => t.cents,
            )
          : sums(own, (m) => m.supplier, amount),
        eur,
      );
    const [bought, spent] = [
      monthly(own, range, (m) => m.boughtCents),
      monthly(own, range, (m) => m.spentCents),
    ];
    const buys = one
      ? { link: `/proveedores/${one}/compras`, query: {} }
      : { link: '/costes/compras', query: { ...range, status: 'received' } };
    const pays = one
      ? { link: `/proveedores/${one}/gastos`, query: {} }
      : { link: '/costes/gastos', query: { ...range } };
    const [purchases, expenses] = [
      own.reduce((s, m) => s + m.purchases, 0),
      own.reduce((s, m) => s + m.expenses, 0),
    ];
    return [
      {
        title: 'Total',
        icon: 'payments',
        total: eur(add(bought) + add(spent)),
        note: '',
        legend: [
          { label: 'Compras', text: eur(add(bought)), fill: TONE.material, edge: TONE.material },
          { label: 'Gastos', text: eur(add(spent)), fill: TONE.expense, edge: TONE.expense },
        ],
        months: bought,
        extra: spent,
        beside: [],
        color: TONE.material,
        extraColor: TONE.expense,
        before: versus(
          add(bought) + add(spent),
          prior.reduce((s, m) => s + m.boughtCents + m.spentCents, 0),
          eur,
        ),
        none: 'Sin compras ni gastos.',
        describe: (b, s) => `Compras ${eur(b)}\nGastos ${eur(s)}`,
        parts: one
          ? [
              { name: 'Compras recibidas', text: num(purchases) },
              { name: 'Gastos anotados', text: num(expenses) },
            ]
          : share(
              sums(
                own,
                (m) => m.supplier,
                (m) => m.boughtCents + m.spentCents,
              ),
              eur,
            ),
        ...buys,
      },
      simpleCard(
        own,
        range,
        (m) => m.boughtCents,
        eur,
        {
          title: 'Compras',
          icon: 'stock',
          color: TONE.material,
          none: 'Sin compras recibidas.',
          parts: parts('compra', (m) => m.boughtCents),
          ...buys,
        },
        prior,
      ),
      simpleCard(
        own,
        range,
        (m) => m.spentCents,
        eur,
        {
          title: 'Gastos',
          icon: 'orders',
          color: TONE.expense,
          none: 'Sin gastos.',
          parts: parts('gasto', (m) => m.spentCents),
          ...pays,
        },
        prior,
      ),
    ];
  });
}
