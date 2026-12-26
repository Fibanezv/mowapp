import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CostSummary } from '@mowapp/shared';
import { TONE } from '../core/tones';
import { costGroups } from '../core/cost-groups';
import { eur, money, todayIso } from '../core/format';
import { ranged } from '../core/ranged';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { Shares } from '../ui/shares';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { COSTS_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Metrics } from '../widgets/metrics';
import { CostsEditors } from './costs-editors';
import { ExpenseList } from './expense-list';
import { generalName } from './general-costs';
import { PurchaseList } from './purchase-list';
import { PageTitle } from '../shell/page-title';

/** Los costes de un vistazo: cuánto y en qué, los últimos gastos y compras, y el reparto por cultivo. */
@Component({
  selector: 'mw-costs-summary',
  imports: [
    Amounts,
    Shares,
    ExpenseList,
    Icon,
    Metrics,
    PageTitle,
    PurchaseList,
    RouterLink,
    State,
    Tabs,
    Tile,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Costes</h1></header>
    <mw-tabs label="Costes" [tabs]="tabs" />
    @if (year.shown()) {
      <mw-metrics
        show="costs"
        class="mb-4"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
        [farmId]="farmId() ?? ''"
        [plotId]="plotId() ?? ''"
      />
      <div class="mb-4 grid gap-4 xl:grid-cols-2">
        <section class="panel flex min-w-0 flex-col" aria-labelledby="ultimos-gastos">
          <header class="border-line flex items-center justify-between gap-3 border-b py-2.5 pr-3 pl-5">
            <h2 id="ultimos-gastos" class="title">Gastos</h2>
            <button class="btn btn-primary" (click)="editors.expense()">
              <mw-icon name="plus" />Anotar gasto
            </button>
          </header>
          <mw-expenses #expenses brief [filters]="none" />
          @if (!expenses.first()) {
            <a class="all" routerLink="/costes/gastos">Ver todos los gastos</a>
          }
        </section>
        <section class="panel flex min-w-0 flex-col" aria-labelledby="ultimas-compras">
          <header class="border-line flex items-center justify-between gap-3 border-b py-2.5 pr-3 pl-5">
            <h2 id="ultimas-compras" class="title">Compras</h2>
            <button class="btn btn-primary" (click)="editors.purchase()">
              <mw-icon name="plus" />Nueva compra
            </button>
          </header>
          <mw-purchases #purchases brief [filters]="none" />
          @if (!purchases.first()) {
            <a class="all" routerLink="/costes/compras">Ver todas las compras</a>
          }
        </section>
      </div>
      <div class="grid items-start gap-4" [class.lg:grid-cols-2]="general().length">
        <mw-tile title="Costes por cultivo" note="Últimos 12 meses">
          @if (crops().length) {
            <mw-shares single="Todo es" [items]="crops()" />
          } @else {
            <p class="text-ink-2">Sin costes de parcelas en los últimos 12 meses.</p>
          }
        </mw-tile>
        @if (general().length) {
          <mw-tile title="Costes generales" note="Últimos 12 meses">
            <p class="text-ink-2 -mt-1 mb-4 text-sm">No son de ninguna parcela y no se reparten.</p>
            <mw-amounts [color]="tone.expense" [items]="general()" />
          </mw-tile>
        }
      </div>
    } @else if (year.failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido calcular los costes"
        action="Reintentar"
        (act)="year.retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
  styles: `
    .all {
      display: flex;
      align-items: center;
      min-height: 3rem;
      margin-top: auto;
      padding-inline: 1.25rem;
      border-top: 1px solid var(--line);
      background: var(--sunken);
      font-size: 0.875rem;
      font-weight: 600;
      text-underline-offset: 4px;
    }
    .all:hover {
      text-decoration: underline;
    }
  `,
})
export class CostsSummaryPage {
  protected readonly tone = TONE;
  readonly from = input<string>();
  readonly to = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly session = inject(Session);
  protected readonly tabs = COSTS_TABS;
  /** Los últimos, sin filtrar. */
  protected readonly none = {};
  protected readonly year = ranged<CostSummary>('/api/v1/costs', () => lastYear(todayIso()));
  private readonly data = computed(() => this.year.shown()!.data);
  protected readonly crops = computed(() => {
    const m2 = this.session.view()?.organization.areaUnit === 'm2';
    return costGroups(this.data().rows, 'crop')
      .filter((g) => g.totalCents)
      .map((g) => {
        const each =
          g.perHaCents === null ? '' : m2 ? `${money(g.perHaCents / 10_000)}/m²` : `${eur(g.perHaCents)}/ha`;
        return {
          id: g.key,
          name: g.name,
          total: [each, eur(g.totalCents)].filter(Boolean).join(' · '),
          parts: [
            { name: 'Mano de obra', value: g.labourCents, fill: TONE.work },
            { name: 'Material', value: g.inputsCents, fill: TONE.material },
            { name: 'Gastos', value: g.expensesCents, fill: TONE.expense },
          ]
            .filter((p) => p.value)
            .map((p) => ({ ...p, text: eur(p.value) })),
        };
      });
  });
  protected readonly general = computed(() =>
    this.data()
      .general.map((g) => ({ name: generalName(g.kind), value: g.cents, text: eur(g.cents) }))
      .sort((a, b) => b.value - a.value),
  );
}
