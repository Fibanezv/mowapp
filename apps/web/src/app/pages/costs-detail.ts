import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router } from '@angular/router';
import type { CostSummary, GeneralCost } from '@mowapp/shared';
import { type CostBy, type CostGroup, costGroups } from '../core/cost-groups';
import { Farm } from '../core/farm';
import { money, todayIso } from '../core/format';
import { ranged } from '../core/ranged';
import { lastYear, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { type Column, DataTable, whole } from '../ui/data-table';
import { State } from '../ui/state';
import { COSTS_TABS, Tabs } from '../ui/tabs';
import { PeriodPicker } from '../widgets/period';
import { generalName } from './general-costs';
import { PageTitle } from '../shell/page-title';

interface Row extends CostGroup {
  /** Su cuenta completa; sin ella, la fila no se abre. */
  link: string[] | null;
}
interface General {
  label: string;
  cents: number;
  path: string;
  params: Params;
}
const add = <T>(rows: T[], amount: (row: T) => number) => rows.reduce((sum, r) => sum + amount(r), 0);
const some = (cents: number) => (cents ? money(cents) : '–');
const WAYS = [
  { id: 'farm', title: 'Costes por finca', column: 'Finca', inside: 'Parcelas' },
  { id: 'plot', title: 'Costes por parcela', column: 'Parcela', inside: 'Cultivos' },
  { id: 'crop', title: 'Costes por cultivo', column: 'Cultivo', inside: 'Parcelas' },
] as const satisfies { id: CostBy; title: string; column: string; inside: string }[];

/** Lo que cuesta cada finca, cada parcela y cada cultivo. El material cuenta cuando se gasta, no cuando se compra. */
@Component({
  selector: 'mw-costs-detail',
  imports: [DataTable, PageTitle, PeriodPicker, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Costes</h1></header>
    <mw-tabs label="Costes" [tabs]="tabs" />
    <mw-period
      class="mb-6"
      label="Periodo"
      [from]="from() ?? ''"
      [to]="to() ?? ''"
      [failed]="data.failed() && !!data.shown()"
      (retry)="data.retry()"
    />
    @for (s of sections(); track s.id) {
      <section class="mb-8" [attr.aria-labelledby]="'costes-' + s.id">
        <h2 class="title mb-3 text-lg" [id]="'costes-' + s.id">{{ s.title }}</h2>
        <div class="panel">
          @if (s.page?.items?.length === 0) {
            <mw-state class="p-5" title="Sin costes en estas fechas" />
          } @else {
            <mw-table
              openLabel="Ver su resultado"
              [file]="s.title"
              [caption]="s.title"
              [columns]="s.columns"
              [page]="s.page"
              [paged]="false"
              [editable]="opens"
              [failed]="data.failed()"
              (edit)="open($event)"
              (retry)="data.retry()"
            />
          }
        </div>
      </section>
    }
    @if (general()?.items?.length) {
      <section aria-labelledby="costes-generales">
        <h2 id="costes-generales" class="title mb-3 text-lg">Costes generales</h2>
        <div class="panel">
          <mw-table
            file="Costes generales"
            caption="Costes generales"
            openLabel="Ver de qué se compone"
            [columns]="generalColumns()"
            [page]="general()"
            [paged]="false"
            [editable]="always"
            (edit)="go($event)"
          />
        </div>
        <p class="text-ink-2 mt-2 text-sm">No son de ninguna parcela y no se reparten.</p>
      </section>
    }
  `,
})
export class CostsDetailPage {
  readonly from = input<string>();
  readonly to = input<string>();
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly farm = inject(Farm);
  protected readonly tabs = COSTS_TABS;
  protected readonly always = () => true;
  protected readonly opens = (row: Row) => !!row.link;
  /** Con unas fechas a medias o imposibles se siguen viendo los últimos doce meses. */
  private readonly period = computed(() => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()));
  protected readonly data = ranged<CostSummary>('/api/v1/costs', () => this.period());

  /** Por finca solo si hay más de una. */
  protected readonly sections = computed(() => {
    const rows = this.data.shown()?.data.rows;
    return WAYS.filter((w) => w.id !== 'farm' || this.farm.many()).map((w) => ({
      ...w,
      ...this.table(w, rows ? costGroups(rows, w.id) : null),
    }));
  });
  protected readonly general = computed(() => {
    const data = this.data.shown()?.data;
    return data ? whole(data.general.map(({ kind, cents }) => ({ ...this.origin(kind), cents }))) : null;
  });
  protected readonly generalColumns = computed((): Column<General>[] => [
    { label: 'Tipo', text: (g) => g.label },
    {
      label: 'Total',
      numeric: true,
      text: (g) => money(g.cents),
      raw: (g) => g.cents / 100,
      total: money(add(this.general()?.items ?? [], (g) => g.cents)),
    },
  ]);

  private table({ id, column, inside }: (typeof WAYS)[number], groups: CostGroup[] | null) {
    return {
      columns: this.columns(column, inside, groups ?? []),
      page: groups && whole(groups.map((g): Row => ({ ...g, link: this.link(id, g) }))),
    };
  }
  private columns(name: string, inside: string, groups: CostGroup[]): Column<Row>[] {
    const m2 = this.session.view()?.organization.areaUnit === 'm2';
    return [
      { label: name, text: (g) => g.name },
      { label: inside, text: (g) => g.detail || '–' },
      {
        label: 'Mano de obra',
        numeric: true,
        text: (g) => some(g.labourCents),
        raw: (g) => g.labourCents / 100,
        total: some(add(groups, (g) => g.labourCents)),
      },
      {
        label: 'Material',
        numeric: true,
        text: (g) => some(g.inputsCents),
        raw: (g) => g.inputsCents / 100,
        total: some(add(groups, (g) => g.inputsCents)),
      },
      {
        label: 'Gastos',
        numeric: true,
        text: (g) => some(g.expensesCents),
        raw: (g) => g.expensesCents / 100,
        total: some(add(groups, (g) => g.expensesCents)),
      },
      {
        label: 'Total',
        main: true,
        numeric: true,
        text: (g) => money(g.totalCents),
        raw: (g) => g.totalCents / 100,
        total: money(add(groups, (g) => g.totalCents)),
      },
      {
        label: m2 ? 'Por m²' : 'Por hectárea',
        numeric: true,
        text: (g) => (g.perHaCents === null ? '–' : money(m2 ? g.perHaCents / 10_000 : g.perHaCents)),
      },
    ];
  }
  private link(by: CostBy, group: CostGroup) {
    if (by === 'plot') return ['/campo/parcelas', group.key, 'resultado'];
    if (by === 'farm') return group.key === 'none' ? null : ['/campo/fincas', group.key, 'resultado'];
    const id = this.data.shown()?.data.rows.find((r) => r.crop === group.key)?.cropId;
    return id ? ['/campo/cultivos', id, 'resultado'] : null;
  }
  protected open(row: Row) {
    void this.router.navigate(row.link!, { queryParams: this.period() });
  }
  protected go(row: General) {
    void this.router.navigate([row.path], { queryParams: row.params });
  }
  /** Nombre de cada coste general y dónde se ve de qué se compone. */
  private origin(kind: GeneralCost) {
    const { from, to } = this.period();
    const label = generalName(kind);
    if (kind === 'compras') return { label, path: '/costes/compras', params: { from, to } as Params };
    if (kind === 'almacen')
      return { label, path: '/almacen/movimientos', params: { kind: 'salida' } as Params };
    return {
      label,
      path: '/costes/gastos',
      params: { category: kind, plotId: 'none', from, to } as Params,
    };
  }
}
