import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router } from '@angular/router';
import { type CampaignView, type CostFigure, type WorkFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, longDate, num, todayIso } from '../core/format';
import { Crops } from '../core/crops';
import { type Place, within } from '../core/place';
import { simpleCard } from '../core/metric';
import { lastYear, type Month, monthly, type Period, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { type MetricCard as Card, MetricCards } from '../ui/metric-cards';
import { State } from '../ui/state';
import { CropPicker } from './crop';
import { PeriodPicker } from './period';
import { PlacePicker } from './place';

interface Part {
  name: string;
  place: Place;
}

/** Partes que se nombran en cada tarjeta; las demás van juntas. */
const TOP = 4;
const TITLES = {
  all: 'Actividad y resultados',
  work: 'Labores, horas, riego y coste',
  harvest: 'Lo cosechado',
  accounts: 'Ventas, costes y resultado',
  costs: 'Costes por mes',
};
const sum = (months: Month[]) => months.reduce((s, m) => s + m.value, 0);

/**
 * Cosecha, trabajo, riego y resultado de la empresa, de una finca, de una parcela o de un cultivo. Es el
 * mismo bloque en todos los niveles: cada tarjeta se reparte por fincas, por parcelas o por cultivos.
 */
@Component({
  selector: 'mw-metrics',
  imports: [CropPicker, MetricCards, PeriodPicker, PlacePicker, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'region', '[attr.aria-label]': 'title()' },
  template: `
    <header class="mb-3 pt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div class="min-w-0">
        <h2 class="title text-lg">{{ title() }}</h2>
        <p class="text-ink-2 text-sm">{{ info() }}</p>
      </div>
      <div class="flex flex-wrap items-end gap-2 max-sm:w-full sm:justify-end">
        @if (by() === 'crop') {
          <mw-crop
            bare
            [cropId]="cropId()"
            (changed)="filter({ farmId: farmId(), plotId: plotId(), cropId: $event })"
          />
        }
        <mw-place
          bare
          [fixed]="fixed()"
          [plots]="plots()"
          [farmId]="farmId()"
          [plotId]="plotId()"
          (changed)="filter($event)"
        />
        @if (!campaign()) {
          <mw-period
            bare
            label="Fechas"
            [from]="from()"
            [to]="to()"
            [failed]="data.failed() && !!data.shown()"
            (retry)="data.retry()"
          />
        }
      </div>
    </header>
    @if (data.shown()) {
      <mw-metric-cards [cards]="cards()" />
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
export class Metrics {
  readonly from = input('');
  readonly to = input('');
  readonly farmId = input('');
  readonly plotId = input('');
  /** Deja elegir también la parcela. */
  readonly plots = input(true);
  readonly cropId = input('');
  /** Por qué se reparte cada tarjeta. Con una finca o un cultivo elegido, por parcelas. */
  readonly by = input<'farm' | 'plot' | 'crop'>('farm');
  /** Todo lo de un sitio, solo lo que se trabaja o se recoge en él, sus ventas y costes o los costes por tipo. */
  readonly show = input<keyof typeof TITLES>('all');
  protected readonly title = computed(() => TITLES[this.show()]);
  /** La finca o la parcela no se puede cambiar: es la de la página. */
  readonly fixed = input(false, { transform: booleanAttribute });
  /** Con ella, las fechas son las suyas y no se pueden cambiar. */
  readonly campaign = input<CampaignView | null>(null);
  private readonly farm = inject(Farm);
  private readonly crops = inject(Crops);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly period = computed(() => {
    const c = this.campaign();
    return c ? readPeriod(c.startDate, c.endDate) : readPeriod(this.from(), this.to());
  });
  protected readonly data = figures(() => this.period() ?? lastYear(todayIso()));

  /** Lo elegido, si existe. */
  private readonly place = computed((): Place => {
    const [farmId, plotId] = [this.farmId(), this.plotId()];
    const crop = this.cropId() ? { cropId: this.cropId() } : {};
    if ((this.plots() || this.fixed()) && this.farm.plots().some((p) => p.id === plotId))
      return { ...crop, plotId };
    return this.farm.sites().some((s) => s.id === farmId) ? { ...crop, farmId } : crop;
  });
  protected readonly info = computed(() => {
    const { farmId, plotId, cropId } = this.place();
    const crop = cropId && this.crops.list().find((c) => c.id === cropId)?.name;
    const range = this.data.shown()?.range;
    const place = plotId
      ? this.farm.plots().find((p) => p.id === plotId)!.name
      : farmId
        ? this.farm.sites().find((s) => s.id === farmId)!.name
        : crop
          ? ''
          : 'Toda la empresa';
    const where = [crop, place].filter(Boolean).join(', ');
    return range ? `${where}, del ${longDate(range.from)} al ${longDate(range.to)}` : where;
  });
  /** Las fincas de la empresa, sus cultivos o las parcelas de lo elegido. */
  private readonly parts = computed((): Part[] => {
    const { farmId, plotId, cropId } = this.place();
    if (this.by() === 'crop' && !cropId)
      return this.crops.list().map((c) => ({ name: c.name, place: { cropId: c.id } }));
    if (plotId) return [];
    const sites = this.farm.sites();
    if (!farmId && this.farm.many() && this.by() === 'farm')
      return sites.map((s) => ({ name: s.name, place: { farmId: s.id } }));
    return sites
      .filter((s) => !farmId || s.id === farmId)
      .flatMap((s) => s.plots.map((p) => ({ name: p.name, place: { plotId: p.id } })));
  });

  protected readonly cards = computed<Card[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { range } = shown;
    const place = this.place();
    const query = { ...range, ...place };
    if (this.show() === 'costs') return this.costs(within(shown.costs ?? [], place), range, query);
    const only = this.show() === 'harvest';
    const work = within(shown.work, place).filter((w) => !only || w.kind === 'cosecha');
    const simple = (
      amount: (w: WorkFigure) => number,
      unit: string,
      more: Pick<Card, 'title' | 'icon' | 'color' | 'none' | 'link'> & { query?: Params },
    ): Card => {
      const months = monthly(work, range, amount);
      const top = months.reduce((a, b) => (b.value > a.value ? b : a));
      const write = (n: number) => `${num(n, n && n < 10 ? 1 : 0)} ${unit}`.trim();
      return {
        query,
        ...more,
        total: write(sum(months)),
        note: top.value ? `Máximo en ${top.label}: ${write(top.value)}` : 'Nada en estas fechas',
        legend: [],
        months,
        extra: [],
        beside: [],
        describe: write,
        parts: this.share((p) => within(work, p).reduce((s, w) => s + amount(w), 0), sum(months), write),
      };
    };
    const harvest = simple((w) => w.harvestKg, 'kg', {
      title: 'Cosecha',
      icon: 'harvest',
      color: 'var(--mark)',
      none: 'Sin cosechas en kilos.',
      link: '/campo/cosechas/detalle',
    });
    const water = simple((w) => w.liters / 1000, 'm³', {
      title: 'Riego',
      icon: 'water',
      color: 'var(--water)',
      none: 'Sin riegos.',
      link: '/labores/detalle',
      query: { ...query, kind: 'riego' },
    });
    const times = only
      ? [
          simple((w) => w.count, '', {
            title: 'Recogidas',
            icon: 'agenda',
            color: 'var(--mark)',
            none: 'Sin cosechas.',
            link: '/campo/cosechas/detalle',
          }),
        ]
      : [];
    if (this.show() === 'work') {
      const own = within(shown.costs ?? [], place).filter((c) => c.kind !== 'expenses');
      const cost = (kind: CostFigure['kind']) =>
        own.filter((c) => c.kind === kind).reduce((s, c) => s + c.cents, 0);
      const link = '/labores/detalle';
      const color = 'var(--mark)';
      return [
        simple((w) => w.count, '', { title: 'Labores', icon: 'work', color, none: 'Sin labores.', link }),
        simple((w) => w.minutes / 60, 'h', {
          title: 'Horas de trabajo',
          icon: 'today',
          color,
          none: 'Sin horas anotadas.',
          link,
        }),
        { ...water, title: 'Agua de riego' },
        ...(shown.costs
          ? [
              simpleCard(own, range, (c) => c.cents, eur, {
                title: 'Coste de las labores',
                icon: 'payments',
                color: 'var(--ink-2)',
                none: 'Sin costes.',
                link: '/costes/detalle',
                query: range,
                parts: [
                  { name: 'Mano de obra', text: eur(cost('labour')) },
                  { name: 'Material', text: eur(cost('inputs')) },
                ],
              }),
            ]
          : []),
      ];
    }
    const cards = [
      harvest,
      ...times,
      simple((w) => w.minutes / 60, 'h', {
        title: only ? 'Trabajo al cosechar' : 'Trabajo',
        icon: 'today',
        color: 'var(--mark)',
        none: 'Sin horas anotadas.',
        link: only ? '/campo/cosechas/detalle' : '/labores/detalle',
      }),
      ...(only ? [] : [water]),
    ];
    // Cada persona ve lo que le permite su puesto: las dos cosas, solo las ventas o nada.
    if (!shown.sales && (only || !shown.costs)) return cards;
    const sales = within(shown.sales ?? [], place);
    // Los costes son de toda la parcela: no se sabe cuáles son de recoger.
    const costs = only ? [] : within(shown.costs ?? [], place);
    const paid = monthly(sales, range, (s) => s.paidCents);
    const pending = monthly(sales, range, (s) => s.pendingCents);
    const spent = monthly(costs, range, (c) => c.cents);
    const balance = (p: Place) =>
      within(sales, p).reduce((s, r) => s + r.paidCents + r.pendingCents, 0) -
      within(costs, p).reduce((s, r) => s + r.cents, 0);
    const mark = 'var(--mark)';
    const legend = [
      ...(shown.sales
        ? [
            { label: 'Cobrado', text: eur(sum(paid)), fill: mark, edge: mark },
            { label: 'Pendiente', text: eur(sum(pending)), fill: 'var(--mark-soft)', edge: mark },
          ]
        : []),
      ...(shown.costs && !only
        ? [{ label: 'Costes', text: eur(sum(spent)), fill: 'var(--ink-2)', edge: 'var(--ink-2)' }]
        : []),
    ];
    const accounts = this.show() === 'accounts';
    const sold = (p: Place) => within(sales, p).reduce((s, r) => s + r.paidCents + r.pendingCents, 0);
    return [
      ...(accounts
        ? [
            {
              title: 'Ventas',
              icon: 'sales',
              total: eur(sold({})),
              note: '',
              legend: legend.slice(0, 2),
              months: paid,
              extra: pending,
              beside: [],
              color: mark,
              none: 'Sin ventas.',
              describe: (cashed, due) => `Cobrado ${eur(cashed)}\nPendiente ${eur(due)}`,
              parts: this.share(sold, sold({}), eur),
              link: '/ventas',
              query: range,
            } satisfies Card,
            this.costs(costs, range, query)[0]!,
          ]
        : cards),
      {
        title: !shown.costs || only ? 'Ventas' : shown.sales ? 'Resultado' : 'Costes',
        icon: 'payments',
        total: eur(balance({})),
        note: '',
        legend,
        months: paid,
        extra: pending,
        beside: spent,
        color: 'var(--mark)',
        none: only ? 'Sin ventas.' : 'Sin ventas ni costes.',
        describe: (cashed, due, out) =>
          [
            ...(shown.sales ? [`Cobrado ${eur(cashed)}`, `Pendiente ${eur(due)}`] : []),
            ...(shown.costs && !only ? [`Costes ${eur(out)}`] : []),
          ].join('\n'),
        parts: this.share(balance, balance({}), eur),
        // Una campaña, una finca, una parcela o un cultivo tiene su cuenta en su ficha; la de todas está en Empresa.
        link: only
          ? '/ventas'
          : this.campaign()
            ? `/campo/campanas/${this.campaign()!.id}/resultado`
            : place.cropId
              ? `/campo/cultivos/${place.cropId}/resultado`
              : place.plotId
                ? `/campo/parcelas/${place.plotId}/resultado`
                : place.farmId
                  ? `/campo/fincas/${place.farmId}/resultado`
                  : accounts
                    ? '/empresa/detalle'
                    : this.session.can('costs.manage')
                      ? '/empresa'
                      : '/ventas',
        query: only ? range : this.campaign() ? place : place.cropId ? { ...query, cropId: null } : range,
      },
    ];
  });

  /** Los costes en total y por tipo. */
  private costs(rows: CostFigure[], range: Period, query: Params): Card[] {
    const kinds = [
      {
        kind: 'labour',
        title: 'Mano de obra',
        icon: 'team',
        link: '/labores/detalle',
        none: 'Sin horas con precio.',
      },
      {
        kind: 'inputs',
        title: 'Material usado',
        icon: 'stock',
        link: '/costes/detalle',
        none: 'Sin material con precio.',
      },
      { kind: 'expenses', title: 'Gastos', icon: 'orders', link: '/costes/gastos', none: 'Sin gastos.' },
    ] as const;
    const card = (
      own: CostFigure[],
      more: Pick<Card, 'title' | 'icon' | 'link' | 'color' | 'none'>,
    ): Card => ({
      ...simpleCard(own, range, (c) => c.cents, eur, {
        ...more,
        query: more.link === '/costes/detalle' ? range : query,
        parts: this.share(
          (p) => within(own, p).reduce((s, c) => s + c.cents, 0),
          own.reduce((s, c) => s + c.cents, 0),
          eur,
        ),
      }),
    });
    return [
      card(rows, {
        title: 'Costes',
        icon: 'payments',
        color: 'var(--ink-2)',
        none: 'Sin costes.',
        link: this.show() === 'costs' ? '/costes/detalle' : '/costes',
      }),
      ...kinds.map(({ kind, ...more }) =>
        card(
          rows.filter((c) => c.kind === kind),
          { ...more, color: 'var(--mark)' },
        ),
      ),
    ];
  }

  /** Reparte un total entre las partes. Al final va lo que no es de ninguna: ventas sin lote y gastos generales. */
  private share(amount: (place: Place) => number, total: number, write: (n: number) => string) {
    if (!this.parts().length) return [];
    const crops = this.by() === 'crop' && !this.place().cropId;
    const all = this.parts()
      .map((p) => ({ name: p.name, value: amount(p.place) }))
      // De los cultivos solo interesan los que tienen algo; las parcelas de una finca salen todas.
      .filter((p) => p.value || !(crops || this.place().cropId))
      .sort((a, b) => b.value - a.value);
    const add = (rows: { value: number }[]) => rows.reduce((s, p) => s + p.value, 0);
    const rest = [
      { name: crops ? 'Los demás' : 'Las demás', value: add(all.slice(TOP)) },
      { name: crops ? 'Sin cultivo o archivado' : 'Sin parcela', value: total - add(all) },
    ];
    return [...all.slice(0, TOP), ...rest.filter((r) => Math.abs(r.value) > 0.01)].map((p) => ({
      name: p.name,
      text: write(p.value),
    }));
  }
  protected filter({ farmId, plotId, cropId }: { farmId: string; plotId: string; cropId?: string }) {
    const queryParams = {
      farmId: (!this.fixed() && farmId) || null,
      plotId: plotId || null,
      ...(cropId !== undefined && { cropId: cropId || null }),
    };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
