import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router, RouterLink } from '@angular/router';
import type { CampaignView, WorkFigure } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, longDate, num, todayIso } from '../core/format';
import { Crops } from '../core/crops';
import { type Place, within } from '../core/place';
import { lastYear, type Month, monthly, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Bars } from '../ui/bars';
import { Icon, type IconName } from '../ui/icon';
import { State } from '../ui/state';
import { CropPicker } from './crop';
import { PeriodPicker } from './period';
import { PlacePicker } from './place';

interface Card {
  title: string;
  icon: IconName;
  total: string;
  /** El mes más alto. */
  note: string;
  /** Lo cobrado, lo pendiente y los costes, que se dibujan juntos. */
  legend: { label: string; text: string; fill: string; edge: string }[];
  months: Month[];
  extra: Month[];
  beside: Month[];
  color: string;
  none: string;
  describe: (value: number, extra: number, beside: number) => string;
  parts: { name: string; text: string }[];
  link: string;
  query: Params;
}
interface Part {
  name: string;
  place: Place;
}

/** Partes que se nombran en cada tarjeta; las demás van juntas. */
const TOP = 4;
const sum = (months: Month[]) => months.reduce((s, m) => s + m.value, 0);

/**
 * Cosecha, trabajo, riego y resultado de la empresa, de una finca, de una parcela o de un cultivo. Es el
 * mismo bloque en todos los niveles: cada tarjeta se reparte por fincas, por parcelas o por cultivos.
 */
@Component({
  selector: 'mw-metrics',
  imports: [Bars, CropPicker, Icon, PeriodPicker, PlacePicker, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'region', 'aria-label': 'Actividad y resultados' },
  template: `
    <header class="mb-3 pt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div class="min-w-0">
        <h2 class="title text-lg">Actividad y resultados</h2>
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
      <ul
        class="grid gap-4 sm:grid-cols-2"
        [class]="cards().length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
      >
        @for (c of cards(); track c.title) {
          <li class="panel flex min-w-0 flex-col p-5">
            <h3>
              <a
                class="group -my-1.5 flex min-h-11 items-center gap-2.5 font-semibold"
                [routerLink]="c.link"
                [queryParams]="c.query"
              >
                <span
                  class="bg-accent text-on-accent grid size-8 shrink-0 place-items-center rounded-md"
                  aria-hidden="true"
                  ><mw-icon [name]="c.icon" [size]="18"
                /></span>
                <span class="flex-1 underline-offset-4 group-hover:underline">{{ c.title }}</span>
                <mw-icon class="text-ink-2" name="right" [size]="18" />
              </a>
            </h3>
            <p class="figure mt-3 text-3xl whitespace-nowrap">{{ c.total }}</p>
            <div class="text-ink-2 mt-1.5 mb-5 flex flex-col sm:min-h-15 text-sm">
              @for (l of c.legend; track l.label) {
                <p class="flex items-center gap-1.5">
                  <i
                    class="size-2.5 rounded-[2px] border"
                    [style.border-color]="l.edge"
                    [style.background]="l.fill"
                  ></i
                  >{{ l.label }}<span class="text-ink ml-auto font-medium tabular-nums">{{ l.text }}</span>
                </p>
              } @empty {
                <p>{{ c.note }}</p>
              }
            </div>
            <mw-bars
              [beside]="c.beside"
              [color]="c.color"
              [none]="c.none"
              [months]="c.months"
              [extra]="c.extra"
              [describe]="c.describe"
            />
            @if (c.parts.length) {
              <dl class="mt-4 text-sm">
                @for (p of c.parts; track p.name) {
                  <div class="border-line flex items-baseline justify-between gap-3 border-t py-2">
                    <dt class="min-w-0">{{ p.name }}</dt>
                    <dd class="font-medium whitespace-nowrap tabular-nums">{{ p.text }}</dd>
                  </div>
                }
              </dl>
            }
          </li>
        }
      </ul>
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
    const work = within(shown.work, place);
    const simple = (
      amount: (w: WorkFigure) => number,
      unit: string,
      more: Pick<Card, 'title' | 'icon' | 'color' | 'none' | 'link'> & { query?: Params },
    ): Card => {
      const months = monthly(work, range, amount);
      const top = months.reduce((a, b) => (b.value > a.value ? b : a));
      const write = (n: number) => `${num(n, n && n < 10 ? 1 : 0)} ${unit}`;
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
    const cards = [
      simple((w) => w.harvestKg, 'kg', {
        title: 'Cosecha',
        icon: 'harvest',
        color: 'var(--mark)',
        none: 'Sin cosechas en kilos.',
        link: '/cosechas/todas',
      }),
      simple((w) => w.minutes / 60, 'h', {
        title: 'Trabajo',
        icon: 'today',
        color: 'var(--mark)',
        none: 'Sin horas anotadas.',
        link: '/labores/todas',
      }),
      simple((w) => w.liters / 1000, 'm³', {
        title: 'Riego',
        icon: 'water',
        color: 'var(--water)',
        none: 'Sin riegos.',
        link: '/labores/todas',
        query: { ...query, kind: 'riego' },
      }),
    ];
    // Cada persona ve lo que le permite su puesto: las dos cosas, solo las ventas o nada.
    if (!shown.sales && !shown.costs) return cards;
    const sales = within(shown.sales ?? [], place);
    const costs = within(shown.costs ?? [], place);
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
      ...(shown.costs
        ? [{ label: 'Costes', text: eur(sum(spent)), fill: 'var(--ink-2)', edge: 'var(--ink-2)' }]
        : []),
    ];
    return [
      ...cards,
      {
        title: !shown.costs ? 'Ventas' : shown.sales ? 'Resultado' : 'Costes',
        icon: 'payments',
        total: eur(balance({})),
        note: '',
        legend,
        months: paid,
        extra: pending,
        beside: spent,
        color: 'var(--mark)',
        none: 'Sin ventas ni costes.',
        describe: (cashed, due, out) =>
          [
            ...(shown.sales ? [`Cobrado ${eur(cashed)}`, `Pendiente ${eur(due)}`] : []),
            ...(shown.costs ? [`Costes ${eur(out)}`] : []),
          ].join('\n'),
        parts: this.share(balance, balance({}), eur),
        // Una campaña, una finca, una parcela o un cultivo tiene su cuenta en su ficha; la de la empresa está en Costes.
        link: this.campaign()
          ? `/campo/campanas/${this.campaign()!.id}/resultado`
          : place.cropId
            ? `/campo/cultivos/${place.cropId}/resultado`
            : place.plotId
              ? `/campo/parcelas/${place.plotId}/resultado`
              : place.farmId
                ? `/campo/fincas/${place.farmId}/resultado`
                : this.session.can('costs.manage')
                  ? '/costes'
                  : '/ventas',
        query: this.campaign() ? place : place.cropId ? { ...query, cropId: null } : range,
      },
    ];
  });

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
