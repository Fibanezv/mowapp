import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router, RouterLink } from '@angular/router';
import { type CampaignView, type CostFigure, type WorkFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, longDate, num, todayIso } from '../core/format';
import { Crops } from '../core/crops';
import { share, sums } from '../core/parts';
import { cents, type Place, within } from '../core/place';
import { asBefore, simpleCard, versus, yearBefore } from '../core/metric';
import { lastYear, type Month, monthly, type Period, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { PALE, TONE } from '../core/tones';
import { type MetricCard as Card, MetricCards } from '../ui/metric-cards';
import { State } from '../ui/state';
import { Icon } from '../ui/icon';
import { Editors } from '../pages/editors';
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
  imports: [CropPicker, Icon, MetricCards, PeriodPicker, PlacePicker, RouterLink, State],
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
      <mw-metric-cards [cards]="cards()">
        @if (session.can('activities.register') && show() !== 'costs' && !campaign()) {
          <button class="btn btn-primary" (click)="editors.activity()">
            <mw-icon name="plus" />Anotar labor
          </button>
        }
      </mw-metric-cards>
      @if (loose(); as cents) {
        <p class="text-ink-2 mt-3 text-sm">
          Hay {{ eur(cents) }} de ventas sin parcela, que no se suman a ninguna.
          <a class="underline underline-offset-4" routerLink="/ventas/pedidos">Se indica en cada pedido</a>.
        </p>
      }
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
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly period = computed(() => {
    const c = this.campaign();
    return c ? readPeriod(c.startDate, c.endDate) : readPeriod(this.from(), this.to());
  });
  protected readonly data = figures(() => this.period() ?? lastYear(todayIso()));

  /** Un año antes, para comparar. */
  private readonly before = figures(() => yearBefore(this.period() ?? lastYear(todayIso())));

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

  protected readonly eur = eur;
  /** Con una finca o una parcela elegida, lo vendido que no es de ninguna: su resultado puede ser mejor. */
  protected readonly loose = computed(() => {
    const sales = this.data.shown()?.sales;
    const { farmId, plotId, cropId } = this.place();
    if (!sales || (this.show() !== 'all' && this.show() !== 'accounts') || (!farmId && !plotId)) return 0;
    return cents(sales.filter((s) => !s.plotId && (!cropId || s.cropId === cropId)));
  });

  protected readonly cards = computed<Card[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { range } = shown;
    const place = this.place();
    const query = { ...range, ...place };
    const old = this.before.shown();
    const prior = asBefore(old, range) ? old : null;
    const spentBefore = within(prior?.costs ?? [], place);
    if (this.show() === 'costs')
      return this.costs(within(shown.costs ?? [], place), spentBefore, range, query);
    const only = this.show() === 'harvest';
    const work = within(shown.work, place).filter((w) => !only || w.kind === 'cosecha');
    const workBefore = within(prior?.work ?? [], place).filter((w) => !only || w.kind === 'cosecha');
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
        before: versus(
          sum(months),
          workBefore.reduce((s, w) => s + amount(w), 0),
          write,
        ),
        parts: this.share((p) => within(work, p).reduce((s, w) => s + amount(w), 0), sum(months), write),
      };
    };
    const picked = simple((w) => w.harvestKg, 'kg', {
      title: 'Cosecha',
      icon: 'harvest',
      color: TONE.harvest,
      none: 'Sin cosechas en kilos.',
      link: '/campo/cosechas/detalle',
    });
    const kilos = this.byCrop(work);
    // Un kilo de trufa y uno de trigo no se parecen: con varios cultivos, se reparte por ellos.
    const harvest: Card =
      kilos.length > 1
        ? { ...picked, note: `Suma de ${kilos.length} cultivos`, parts: kilos.slice(0, TOP + 1) }
        : picked;
    const water = simple((w) => w.liters / 1000, 'm³', {
      title: 'Riego',
      icon: 'water',
      color: TONE.water,
      none: 'Sin riegos.',
      link: '/campo/labores/detalle',
      query: { ...query, kind: 'riego' },
    });
    const times = only
      ? [
          simple((w) => w.count, '', {
            title: 'Recogidas',
            icon: 'agenda',
            color: TONE.expense,
            none: 'Sin cosechas.',
            link: '/campo/cosechas/detalle',
          }),
        ]
      : [];
    if (this.show() === 'work') {
      const own = within(shown.costs ?? [], place).filter((c) => c.kind !== 'expenses');
      const cost = (kind: CostFigure['kind']) =>
        own.filter((c) => c.kind === kind).reduce((s, c) => s + c.cents, 0);
      const link = '/campo/labores/detalle';
      return [
        simple((w) => w.count, '', {
          title: 'Labores',
          icon: 'work',
          color: TONE.sales,
          none: 'Sin labores.',
          link,
        }),
        simple((w) => w.minutes / 60, 'h', {
          title: 'Horas de trabajo',
          icon: 'today',
          color: TONE.work,
          none: 'Sin horas anotadas.',
          link,
        }),
        { ...water, title: 'Agua de riego' },
        ...(shown.costs
          ? [
              simpleCard(
                own,
                range,
                (c) => c.cents,
                eur,
                {
                  title: 'Coste de las labores',
                  icon: 'payments',
                  color: TONE.costs,
                  none: 'Sin costes.',
                  link: '/costes/detalle',
                  query: range,
                  parts: [
                    { name: 'Mano de obra', text: eur(cost('labour')) },
                    { name: 'Material', text: eur(cost('inputs')) },
                  ],
                },
                spentBefore.filter((c) => c.kind !== 'expenses'),
              ),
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
        color: TONE.work,
        none: 'Sin horas anotadas.',
        link: only ? '/campo/cosechas/detalle' : '/campo/labores/detalle',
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
    const mark = TONE.sales;
    const salesBefore = within(prior?.sales ?? [], place);
    const soldBefore = salesBefore.reduce((s, r) => s + r.paidCents + r.pendingCents, 0);
    const outBefore = only ? 0 : spentBefore.reduce((s, r) => s + r.cents, 0);
    // Con ventas o costes, no solo si la resta da algo.
    const balanceBefore = soldBefore || outBefore ? soldBefore - outBefore : 0;
    const legend = [
      ...(shown.sales
        ? [
            { label: 'Cobrado', text: eur(sum(paid)), fill: mark, edge: mark },
            { label: 'Pendiente', text: eur(sum(pending)), fill: PALE, edge: mark },
          ]
        : []),
      ...(shown.costs && !only
        ? [{ label: 'Costes', text: eur(sum(spent)), fill: TONE.costs, edge: TONE.costs }]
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
              before: versus(sold({}), soldBefore, eur),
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
            this.costs(costs, spentBefore, range, query)[0]!,
          ]
        : cards),
      {
        title: !shown.costs || only ? 'Ventas' : shown.sales ? 'Resultado' : 'Costes',
        icon: 'payments',
        total: eur(balance({})),
        before: versus(balance({}), balanceBefore, eur),
        note: '',
        legend,
        months: paid,
        extra: pending,
        beside: spent,
        color: TONE.sales,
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

  /** Los kilos de cada cultivo, si no se ha elegido uno. */
  private byCrop(work: WorkFigure[]) {
    if (this.place().cropId) return [];
    const names = new Map(this.crops.list().map((c) => [c.id, c.name]));
    const all = sums(
      work,
      (w) => names.get(w.cropId ?? '') ?? 'Sin cultivo o archivado',
      (w) => w.harvestKg,
    );
    return share(all, (n) => `${num(n, n < 10 ? 1 : 0)} kg`, { top: TOP, rest: 'Los demás' });
  }

  /** Los costes en total y por tipo. */
  private costs(rows: CostFigure[], before: CostFigure[], range: Period, query: Params): Card[] {
    const kinds = [
      {
        kind: 'labour',
        title: 'Mano de obra',
        icon: 'team',
        color: TONE.work,
        link: '/campo/labores/detalle',
        none: 'Sin horas con precio.',
      },
      {
        kind: 'inputs',
        title: 'Material usado',
        icon: 'stock',
        color: TONE.material,
        link: '/costes/detalle',
        none: 'Sin material con precio.',
      },
      {
        kind: 'expenses',
        title: 'Gastos',
        icon: 'orders',
        color: TONE.expense,
        link: '/costes/gastos',
        none: 'Sin gastos.',
      },
    ] as const;
    const card = (
      own: CostFigure[],
      old: CostFigure[],
      more: Pick<Card, 'title' | 'icon' | 'link' | 'color' | 'none'>,
    ): Card => ({
      ...simpleCard(
        own,
        range,
        (c) => c.cents,
        eur,
        {
          ...more,
          query: more.link === '/costes/detalle' ? range : query,
          parts: this.share(
            (p) => within(own, p).reduce((s, c) => s + c.cents, 0),
            own.reduce((s, c) => s + c.cents, 0),
            eur,
          ),
        },
        old,
      ),
    });
    return [
      card(rows, before, {
        title: 'Costes',
        icon: 'payments',
        color: TONE.costs,
        none: 'Sin costes.',
        link: this.show() === 'costs' ? '/costes/detalle' : '/costes',
      }),
      ...kinds.map(({ kind, ...more }) =>
        card(
          rows.filter((c) => c.kind === kind),
          before.filter((c) => c.kind === kind),
          more,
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
