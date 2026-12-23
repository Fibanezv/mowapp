import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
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
const sum = (rows: { value: number }[]) => rows.reduce((s, m) => s + m.value, 0);

/** Horas, riego y ventas por mes, de la empresa, de una finca o de una parcela, con sus fechas. */
@Component({
  selector: 'mw-figures',
  imports: [Bars, PeriodPicker, RouterLink, State, Tile],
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
                    routerLink="/ventas"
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
          @if (farm.many()) {
            <mw-tile class="md:col-span-2" title="Por finca" [note]="span()">
              <ul>
                @for (f of byFarm(); track f.name) {
                  <li class="border-line flex min-h-11 items-center justify-between gap-3 border-t">
                    <span>{{ f.name }}</span><span class="font-medium tabular-nums">{{ eur(f.cents) }}</span>
                  </li>
                }
              </ul>
              <p class="text-ink-2 mt-2 text-sm">
                Una venta es de la finca donde se cosechó el lote vendido. Lo que se vende sin lote va en
                «Otras ventas».
              </p>
            </mw-tile>
          }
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
  `,
})
export class FiguresPanel {
  readonly place = input<Place>({});
  readonly show = input<'all' | 'work' | 'sales'>('all');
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
    if (this.show() !== 'sales') {
      const hours = monthly(work, range, (w) => w.minutes);
      const water = monthly(work, range, (w) => w.liters / 1000);
      const query = { ...range, ...this.place() };
      charts.push(
        {
          title: 'Horas de trabajo',
          total: `${num(sum(hours) / 60, 0)} h`,
          link: '/labores',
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
          link: '/labores',
          query: { ...query, kind: 'riego' },
          months: water,
          extra: [],
          color: 'var(--water)',
          none: 'No hay riegos registrados.',
          describe: (m3) => `${num(m3)} m³`,
        },
      );
    }
    if (sales && this.show() !== 'work')
      charts.push({
        title: 'Ventas',
        total: eur(cents(sales)),
        // Los pedidos no son de una finca: desde ella se va al resumen, que explica el reparto.
        link: this.whole() ? '/ventas' : '/ventas/resumen',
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
  protected readonly byFarm = computed(() => {
    const sales = this.data.shown()?.sales ?? [];
    const farms = this.farm
      .sites()
      .map((s) => ({ name: s.name, cents: cents(within(sales, { farmId: s.id })) }));
    const rest = cents(sales) - farms.reduce((s, f) => s + f.cents, 0);
    return [...farms, ...(rest ? [{ name: 'Otras ventas', cents: rest }] : [])];
  });
}
