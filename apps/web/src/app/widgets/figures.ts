import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type SalesFigure, type WorkFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { duration, eur, longDate, num, todayIso } from '../core/format';
import { cents, type Place, within } from '../core/place';
import { lastYear, type Month, monthly, readPeriod } from '../core/series';
import { Bars } from '../ui/bars';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';
import { PeriodPicker } from './period';

interface Chart {
  title: string;
  total: string;
  link: string;
  query: Params;
  months: Month[];
  /** Lo que falta por cobrar, encima de lo cobrado. */
  extra: Month[];
  color: string;
  none: string;
  describe: (value: number, extra: number) => string;
}
interface Row {
  name: string;
  value: string;
  detail?: string;
  link?: string;
  query?: Params;
}
interface List {
  title: string;
  rows: Row[];
  none: string;
  text?: string;
  wide?: boolean;
}
type Amount = 'count' | 'minutes' | 'harvestKg';

/** Parcelas que se nombran en cada lista. */
const TOP = 8;
const add = (rows: WorkFigure[], key: Amount) => rows.reduce((s, r) => s + r[key], 0);
const sum = (rows: { value: number }[]) => rows.reduce((s, m) => s + m.value, 0);

/** Horas, riego, cosecha y ventas por mes, de la empresa, de una finca o de una parcela, con sus fechas. */
@Component({
  selector: 'mw-figures',
  imports: [Bars, NgTemplateOutlet, PeriodPicker, RouterLink, State, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <ng-content />
      <mw-period
        [label]="label()"
        [from]="from()"
        [to]="to()"
        [failed]="data.failed() && !!data.shown()"
        (retry)="data.retry()"
      />
    </div>
    @if (data.shown()) {
      <div class="grid gap-4 md:grid-cols-2" [class.xl:grid-cols-3]="charts().length === 3">
        @for (c of charts(); track c.title) {
          <mw-tile [title]="c.title" [note]="span()" [link]="c.link" [query]="c.query">
            <p class="figure text-3xl" [class.mb-4]="!c.extra.length">{{ c.total }}</p>
            @if (c.extra.length) {
              <p class="text-ink-2 mt-1 mb-4 flex flex-wrap gap-x-4 text-sm">
                <span class="flex items-center gap-1.5"
                  ><i class="size-2.5 rounded-[2px]" style="background: var(--mark)"></i>Cobrado
                  {{ eur(total(c.months)) }}</span
                >
                <span class="flex items-center gap-1.5"
                  ><i
                    class="size-2.5 rounded-[2px] border"
                    style="background: var(--mark-soft); border-color: var(--mark)"
                  ></i
                  >Pendiente {{ eur(total(c.extra)) }}</span
                >
              </p>
            }
            <mw-bars
              class="mt-auto"
              [color]="c.color"
              [none]="c.none"
              [months]="c.months"
              [extra]="c.extra"
              [describe]="c.describe"
            />
          </mw-tile>
        }
        @if (whole() && show() === 'sales') {
          <mw-tile title="Pendiente de cobro" note="De todos los pedidos">
            <p class="figure mb-3 text-3xl">{{ eur(data.shown()!.owed?.pendingCents ?? 0) }}</p>
            <ul class="mt-auto">
              @for (o of owed(); track o.label) {
                <li class="border-line border-t">
                  <a
                    class="flex min-h-11 items-center justify-between gap-3 underline-offset-4 hover:underline"
                    routerLink="/ventas/pedidos"
                    [queryParams]="{ payment: o.payment }"
                    ><span>{{ o.label }}</span
                    ><span class="font-medium tabular-nums" [class.text-danger]="o.warn">{{
                      eur(o.cents)
                    }}</span></a
                  >
                </li>
              }
            </ul>
          </mw-tile>
        }
        @for (l of lists(); track l.title) {
          <mw-tile [class.md:col-span-2]="l.wide" [title]="l.title" [note]="span()">
            <ul>
              @for (r of l.rows; track r.name) {
                <li class="border-line border-t">
                  @if (r.link) {
                    <a
                      class="group flex min-h-11 items-center justify-between gap-3"
                      [routerLink]="r.link"
                      [queryParams]="r.query"
                      ><ng-container *ngTemplateOutlet="row; context: { $implicit: r }"
                    /></a>
                  } @else {
                    <div class="flex min-h-11 items-center justify-between gap-3">
                      <ng-container *ngTemplateOutlet="row; context: { $implicit: r }" />
                    </div>
                  }
                </li>
              } @empty {
                <li class="text-ink-2">{{ l.none }}</li>
              }
            </ul>
            @if (l.text) {
              <p class="text-ink-2 mt-2 text-sm">{{ l.text }}</p>
            }
          </mw-tile>
        }
      </div>
    } @else if (data.failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        action="Reintentar"
        (act)="data.retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
    <ng-template #row let-r>
      <span class="underline-offset-4 group-hover:underline">{{ r.name }}</span>
      <span class="text-right whitespace-nowrap tabular-nums">
        @if (r.detail) {
          <span class="text-ink-2 mr-3 text-sm">{{ r.detail }}</span>
        }
        <span class="font-medium">{{ r.value }}</span></span
      >
    </ng-template>
  `,
})
export class FiguresPanel {
  readonly place = input<Place>({});
  readonly show = input<'all' | 'work' | 'harvest' | 'sales'>('all');
  readonly label = input('Periodo');
  readonly from = input('');
  readonly to = input('');
  protected readonly farm = inject(Farm);
  protected readonly eur = eur;
  protected readonly total = sum;
  private readonly chosen = computed(() => readPeriod(this.from(), this.to()));
  protected readonly data = figures(() => this.chosen() ?? lastYear(todayIso()));
  protected readonly whole = computed(() => !Object.keys(this.place()).length);
  protected readonly span = computed(() => {
    const range = this.data.shown()?.range;
    if (!range || !this.chosen()) return 'Últimos 12 meses';
    return `${longDate(range.from)} – ${longDate(range.to)}`;
  });

  protected readonly charts = computed<Chart[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { range } = shown;
    const work = within(shown.work, this.place());
    const sales = shown.sales && within(shown.sales, this.place());
    const charts: Chart[] = [];
    const query = { ...range, ...this.place() };
    if (this.show() === 'harvest') {
      const kilos = monthly(work, range, (w) => w.harvestKg);
      charts.push({
        title: 'Cosecha',
        total: `${num(sum(kilos))} kg`,
        link: '/cosechas/todas',
        query,
        months: kilos,
        extra: [],
        color: 'var(--mark)',
        none: 'No hay cosechas en kilos en estas fechas.',
        describe: (kg) => `${num(kg)} kg`,
      });
    }
    if (this.show() === 'all' || this.show() === 'work') {
      const hours = monthly(work, range, (w) => w.minutes);
      const water = monthly(work, range, (w) => w.liters / 1000);
      charts.push(
        {
          title: 'Horas de trabajo',
          total: `${num(sum(hours) / 60, 0)} h`,
          link: '/labores/todas',
          query,
          months: hours,
          extra: [],
          color: 'var(--mark)',
          none: 'No hay horas anotadas.',
          describe: (minutes) => duration(minutes),
        },
        {
          title: 'Agua de riego',
          total: `${num(sum(water), 0)} m³`,
          link: '/labores/todas',
          query: { ...query, kind: 'riego' },
          months: water,
          extra: [],
          color: 'var(--water)',
          none: 'No hay riegos registrados.',
          describe: (m3) => `${num(m3)} m³`,
        },
      );
    }
    if (sales && (this.show() === 'all' || this.show() === 'sales'))
      charts.push({
        title: 'Ventas',
        total: eur(cents(sales)),
        // Los pedidos no son de una finca: desde ella se va al resumen, que explica el reparto.
        link: this.whole() ? '/ventas/pedidos' : '/ventas',
        query: range,
        months: monthly(sales, range, (s) => s.paidCents),
        extra: monthly(sales, range, (s) => s.pendingCents),
        color: 'var(--mark)',
        none: this.whole() ? 'No hay ventas en estas fechas.' : 'No hay ventas de lotes cosechados aquí.',
        describe: (paid, pending) => `Cobrado ${eur(paid)}\nPendiente ${eur(pending)}`,
      });
    return charts;
  });
  protected readonly owed = computed(() => {
    const { pendingCents = 0, overdueCents = 0 } = this.data.shown()?.owed ?? {};
    return [
      { label: 'Vencido', cents: overdueCents, payment: 'overdue', warn: overdueCents > 0 },
      { label: 'Todavía en plazo', cents: pendingCents - overdueCents, payment: 'pending', warn: false },
    ];
  });
  /** Lo mismo que los gráficos, repartido. Solo en los resúmenes: una ficha ya es de una parcela o una finca. */
  protected readonly lists = computed<List[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const query = { ...shown.range, ...this.place() };
    const work = within(shown.work, this.place());
    switch (this.show()) {
      case 'work':
        return [
          {
            title: 'Por tipo',
            none: 'No hay labores en estas fechas.',
            rows: ACTIVITY_KINDS.flatMap((kind) => {
              const rows = work.filter((w) => w.kind === kind);
              const count = add(rows, 'count');
              const minutes = add(rows, 'minutes');
              return count
                ? [
                    {
                      name: ACTIVITY_LABELS[kind],
                      detail: count === 1 ? '1 vez' : `${num(count)} veces`,
                      value: minutes ? `${num(minutes / 60, 0)} h` : '–',
                      link: '/labores/todas',
                      query: { ...query, kind },
                    },
                  ]
                : [];
            }),
          },
          {
            title: 'Por parcela',
            none: 'No hay horas anotadas.',
            rows: this.byPlot(work, 'minutes', '/labores/todas', query, (minutes) => ({
              value: `${num(minutes / 60, 0)} h`,
            })),
          },
        ];
      case 'harvest':
        return [
          {
            title: 'Por parcela',
            none: 'No hay cosechas en kilos en estas fechas.',
            rows: this.byPlot(work, 'harvestKg', '/cosechas/todas', query, (kg, areaHa) => ({
              value: `${num(kg)} kg`,
              detail: areaHa ? this.farm.perArea(kg, areaHa) : '',
            })),
          },
        ];
      case 'sales':
        return this.whole() && this.farm.many()
          ? [
              {
                title: 'Por finca',
                wide: true,
                none: '',
                rows: this.salesByFarm(shown.sales ?? []),
                text: 'Una venta es de la finca donde se cosechó el lote vendido. Lo que se vende sin lote va en «Otras ventas».',
              },
            ]
          : [];
      default:
        return [];
    }
  });

  /** Las parcelas con más cantidad, y el resto junto. */
  private byPlot(
    work: WorkFigure[],
    key: Amount,
    link: string,
    query: Params,
    show: (amount: number, areaHa: number | null) => { value: string; detail?: string },
  ): Row[] {
    const known = new Map(this.farm.plots().map((p) => [p.id, p]));
    const all = [...new Set(work.map((w) => w.plotId!))]
      .map((id) => ({ id, plot: known.get(id), amount: add(within(work, { plotId: id }), key) }))
      .filter((p) => p.amount)
      .sort((a, b) => b.amount - a.amount);
    // Las archivadas no tienen nombre a mano: van con el resto.
    const top = all.filter((p) => p.plot).slice(0, TOP);
    const rest = all.filter((p) => !top.includes(p));
    return [
      ...top.map(({ id, plot, amount }) => ({
        name: plot!.name,
        ...show(amount, plot!.areaHa),
        link,
        query: { ...query, plotId: id },
      })),
      ...(rest.length
        ? [
            {
              name: 'Otras parcelas',
              ...show(
                rest.reduce((s, p) => s + p.amount, 0),
                null,
              ),
            },
          ]
        : []),
    ];
  }
  private salesByFarm(sales: SalesFigure[]): Row[] {
    const farms = this.farm
      .sites()
      .map((s) => ({ name: s.name, cents: cents(within(sales, { farmId: s.id })) }));
    const rest = cents(sales) - farms.reduce((s, f) => s + f.cents, 0);
    return [...farms, ...(rest ? [{ name: 'Otras ventas', cents: rest }] : [])].map((f) => ({
      name: f.name,
      value: eur(f.cents),
    }));
  }
}
