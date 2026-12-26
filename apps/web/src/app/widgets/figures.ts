import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type WorkFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { duration, longDate, num, todayIso } from '../core/format';
import { type Place, within } from '../core/place';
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
  color: string;
  none: string;
  describe: (value: number) => string;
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
}
type Amount = 'count' | 'minutes';

/** Parcelas que se nombran en cada lista. */
const TOP = 8;
const add = (rows: WorkFigure[], key: Amount) => rows.reduce((s, r) => s + r[key], 0);
const sum = (rows: { value: number }[]) => rows.reduce((s, m) => s + m.value, 0);

/** Horas y riego por mes, por tipo de labor y por parcela, con sus fechas. */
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
      <div class="grid gap-4 md:grid-cols-2">
        @for (c of charts(); track c.title) {
          <mw-tile [title]="c.title" [note]="span()" [link]="c.link" [query]="c.query">
            <p class="figure mb-4 text-3xl">{{ c.total }}</p>
            <mw-bars
              class="mt-auto"
              [color]="c.color"
              [none]="c.none"
              [months]="c.months"
              [describe]="c.describe"
            />
          </mw-tile>
        }
        @for (l of lists(); track l.title) {
          <mw-tile [title]="l.title" [note]="span()">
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
  readonly label = input('Periodo');
  readonly from = input('');
  readonly to = input('');
  private readonly farm = inject(Farm);
  private readonly chosen = computed(() => readPeriod(this.from(), this.to()));
  protected readonly data = figures(() => this.chosen() ?? lastYear(todayIso()));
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
    const query = { ...range, ...this.place() };
    const hours = monthly(work, range, (w) => w.minutes);
    const water = monthly(work, range, (w) => w.liters / 1000);
    return [
      {
        title: 'Horas de trabajo',
        total: `${num(sum(hours) / 60, 0)} h`,
        link: '/labores/todas',
        query,
        months: hours,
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
        color: 'var(--water)',
        none: 'No hay riegos registrados.',
        describe: (m3) => `${num(m3)} m³`,
      },
    ];
  });
  /** Lo mismo que los gráficos, repartido. */
  protected readonly lists = computed<List[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const query = { ...shown.range, ...this.place() };
    const work = within(shown.work, this.place());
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
  });

  /** Las parcelas con más cantidad, y el resto junto. */
  private byPlot(
    work: WorkFigure[],
    key: Amount,
    link: string,
    query: Params,
    show: (amount: number) => { value: string; detail?: string },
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
        ...show(amount),
        link,
        query: { ...query, plotId: id },
      })),
      ...(rest.length
        ? [
            {
              name: 'Otras parcelas',
              ...show(rest.reduce((s, p) => s + p.amount, 0)),
            },
          ]
        : []),
    ];
  }
}
