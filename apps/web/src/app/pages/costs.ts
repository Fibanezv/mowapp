import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { type CostSummary, EXPENSE_CATEGORY_LABELS, type GeneralCost } from '@mowapp/shared';
import { type CostBy, type CostGroup, costGroups } from '../core/cost-groups';
import { Farm } from '../core/farm';
import { money, todayIso } from '../core/format';
import { live } from '../core/records';
import { lastYear, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { COSTS_TABS, Tabs } from '../ui/tabs';
import { PeriodPicker } from '../widgets/period';
import { CostsEditors } from './costs-editors';

const some = (cents: number) => (cents ? money(cents) : '–');

const WAYS: { id: CostBy; param: string | null; label: string; column: string }[] = [
  { id: 'farm', param: 'finca', label: 'Por finca', column: 'Finca' },
  { id: 'plot', param: null, label: 'Por parcela', column: 'Parcela' },
  { id: 'crop', param: 'cultivo', label: 'Por cultivo', column: 'Cultivo' },
];

/** Lo que cuesta cada finca, parcela o cultivo. Un producto cuenta cuando se gasta, no cuando se compra. */
@Component({
  selector: 'mw-costs',
  imports: [Icon, PeriodPicker, RouterLink, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Costes</h1>
      <button class="btn btn-primary" (click)="editors.expense()"><mw-icon name="plus" />Anotar gasto</button>
    </header>
    <mw-tabs label="Costes" [tabs]="tabs" />
    <mw-period class="mb-4" label="Periodo" [from]="from() ?? ''" [to]="to() ?? ''" />
    @if (resource.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido calcular los costes"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else if (!summary()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else {
      <div [class.opacity-60]="resource.isLoading()" [attr.aria-busy]="resource.isLoading()">
        <dl class="panel mb-4 grid grid-cols-2 lg:grid-cols-5">
          @for (f of figures(); track f.label) {
            <div class="px-5 py-4 max-lg:first:col-span-2">
              <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
              <dd class="figure" [class]="$first ? 'text-3xl' : 'pt-1.5 text-xl'">{{ money(f.cents) }}</dd>
            </div>
          }
        </dl>
        @if (missing().length) {
          <section class="panel mb-4 px-5 py-4" aria-label="Lo que falta por valorar">
            <p class="font-semibold">El coste real es mayor: falta el precio de algunas cosas</p>
            <ul class="mt-1">
              @for (m of missing(); track m.text) {
                <li class="flex flex-wrap items-center gap-x-3">
                  <span>{{ m.text }}</span>
                  @if (m.path) {
                    <a
                      class="inline-flex min-h-11 items-center underline underline-offset-4"
                      [routerLink]="m.path"
                      >{{ m.action }}</a
                    >
                  }
                </li>
              }
            </ul>
          </section>
        }
        <section class="panel mb-4" aria-labelledby="reparto">
          <div
            class="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 max-sm:px-4"
          >
            <h2 id="reparto" class="title">{{ way().label }}</h2>
            <div class="flex gap-1" role="group" aria-label="Agrupar los costes">
              @for (o of ways(); track o.id) {
                <button
                  class="rounded-plot min-h-11 px-3 font-medium"
                  [class]="by() === o.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
                  [attr.aria-pressed]="by() === o.id"
                  (click)="group(o.param)"
                >
                  {{ o.label }}
                </button>
              }
            </div>
          </div>
          @if (groups().length) {
            <table class="block w-full text-left lg:table">
              <caption class="sr-only">
                Costes del periodo
              </caption>
              <thead class="hidden lg:table-header-group">
                <tr class="border-line border-b text-sm">
                  <th scope="col" class="px-5 py-3 font-semibold">
                    {{ way().column }}
                  </th>
                  @for (c of columns(); track c.label) {
                    <th scope="col" class="px-5 py-3 text-right font-semibold">{{ c.label }}</th>
                  }
                </tr>
              </thead>
              <tbody class="block lg:table-row-group">
                @for (g of groups(); track g.key) {
                  <tr
                    class="border-line grid grid-cols-2 gap-x-4 gap-y-1 border-b p-4 last:border-0 lg:table-row lg:p-0"
                  >
                    <th scope="row" class="col-span-2 font-normal lg:px-5 lg:py-3">
                      @if (by() !== 'crop') {
                        <a
                          class="inline-flex min-h-11 items-center font-medium underline decoration-[var(--line)] decoration-2 underline-offset-4 hover:decoration-current lg:-my-2.5"
                          routerLink="/labores/todas"
                          [queryParams]="{ ...g.place, from: period().from, to: period().to }"
                          >{{ g.name }}<span class="sr-only">. Ver sus labores</span></a
                        >
                      } @else {
                        <span class="font-medium">{{ g.name }}</span>
                      }
                      @if (g.detail) {
                        <span class="text-ink-2 block text-sm">{{ g.detail }}</span>
                      }
                    </th>
                    @for (c of columns(); track c.label) {
                      <td
                        class="whitespace-nowrap tabular-nums lg:px-5 lg:py-3 lg:text-right"
                        [class.font-medium]="c.strong"
                      >
                        <span class="text-ink-2 block text-sm lg:hidden">{{ c.label }}</span>
                        @if (c.expenses && by() !== 'crop' && g.expensesCents) {
                          <a
                            class="inline-flex min-h-11 items-center underline underline-offset-4 -my-2.5"
                            routerLink="/costes/gastos"
                            [queryParams]="{ ...g.place, from: period().from, to: period().to }"
                            >{{ c.text(g) }}</a
                          >
                        } @else {
                          {{ c.text(g) }}
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <mw-state
              class="p-5"
              title="Nada en estas fechas"
              text="Aquí se suman las labores con horas o productos y los gastos de cada parcela."
            />
          }
        </section>
        @if (general().length) {
          <section class="panel max-w-3xl" aria-labelledby="generales">
            <div class="border-line border-b px-5 py-4">
              <h2 id="generales" class="title">Costes generales</h2>
              <p class="text-ink-2 text-sm">No son de ninguna parcela y no se reparten.</p>
            </div>
            <ul>
              @for (g of general(); track g.label) {
                <li class="border-line border-b last:border-0">
                  <a
                    class="hover:bg-sunken flex min-h-12 items-center justify-between gap-4 px-5 py-2"
                    [routerLink]="g.path"
                    [queryParams]="g.params"
                  >
                    <span>{{ g.label }}</span><span class="font-medium whitespace-nowrap tabular-nums">{{
                      money(g.cents)
                    }}</span>
                  </a>
                </li>
              }
            </ul>
          </section>
        }
      </div>
    }
  `,
})
export class CostsPage {
  readonly from = input<string>();
  readonly to = input<string>();
  /** `finca`, `cultivo` o, sin indicar, por parcela. */
  readonly por = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly tabs = COSTS_TABS;
  protected readonly money = money;
  private readonly farm = inject(Farm);
  /** Por finca solo si hay más de una. */
  protected readonly ways = computed(() => WAYS.filter((w) => w.id !== 'farm' || this.farm.many()));
  protected readonly way = computed(
    () => this.ways().find((w) => w.param === this.por()) ?? WAYS.find((w) => w.id === 'plot')!,
  );
  protected readonly by = computed(() => this.way().id);
  /** Con unas fechas a medias o imposibles se siguen viendo los últimos doce meses. */
  protected readonly period = computed(() => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()));
  protected readonly resource = live<CostSummary>(() => ({
    url: '/api/v1/costs',
    params: { ...this.period() },
  }));
  protected readonly summary = linkedSignal<CostSummary | null, CostSummary | null>({
    source: computed(() => (this.resource.hasValue() ? this.resource.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  protected readonly groups = computed(() => costGroups(this.summary()?.rows ?? [], this.by()));
  protected readonly figures = computed(() => {
    const s = this.summary();
    const sum = (key: 'labourCents' | 'inputsCents' | 'expensesCents') =>
      (s?.rows ?? []).reduce((all, row) => all + row[key], 0);
    const parts = [
      { label: 'Mano de obra', cents: sum('labourCents') },
      { label: 'Productos usados', cents: sum('inputsCents') },
      { label: 'Gastos de las parcelas', cents: sum('expensesCents') },
      { label: 'Costes generales', cents: (s?.general ?? []).reduce((all, g) => all + g.cents, 0) },
    ];
    return [{ label: 'Total', cents: parts.reduce((all, p) => all + p.cents, 0) }, ...parts];
  });
  protected readonly columns = computed(() => {
    const m2 = this.session.view()?.organization.areaUnit === 'm2';
    const perArea = (g: CostGroup) =>
      g.perHaCents === null ? '–' : money(m2 ? g.perHaCents / 10_000 : g.perHaCents);
    return [
      { label: 'Mano de obra', text: (g: CostGroup) => some(g.labourCents) },
      { label: 'Productos', text: (g: CostGroup) => some(g.inputsCents) },
      { label: 'Gastos', text: (g: CostGroup) => some(g.expensesCents), expenses: true },
      { label: 'Total', text: (g: CostGroup) => money(g.totalCents), strong: true },
      { label: m2 ? 'Por m²' : 'Por hectárea', text: perArea },
    ];
  });
  protected readonly general = computed(() =>
    (this.summary()?.general ?? []).map(({ kind, cents }) => ({ ...this.origin(kind), cents })),
  );
  protected readonly missing = computed(() => {
    const { activities, items } = this.summary()?.missing ?? { activities: 0, items: [] };
    const list: { text: string; path?: string[]; action?: string }[] = items.map((i) => ({
      text: `${i.name}: no tiene coste.`,
      path: ['/almacen/articulos', i.id],
      action: 'Abrir el artículo',
    }));
    if (activities)
      list.unshift({
        text: `${activities === 1 ? 'Una labor tiene' : `${activities} labores tienen`} horas sin precio.`,
        ...(this.session.can('organization.edit')
          ? { path: ['/empresa'], action: 'Poner el coste de la hora' }
          : {}),
      });
    return list;
  });

  protected group(por: string | null) {
    const queryParams = { por };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
  /** Nombre de cada coste general y dónde se ve de qué se compone. */
  private origin(kind: GeneralCost) {
    const { from, to } = this.period();
    if (kind === 'compras')
      return {
        label: 'Portes y otros conceptos de las compras',
        path: '/costes/compras',
        params: { from, to },
      };
    if (kind === 'almacen')
      return {
        label: 'Salidas y mermas del almacén',
        path: '/almacen/movimientos',
        params: { kind: 'salida' },
      };
    return {
      label: EXPENSE_CATEGORY_LABELS[kind],
      path: '/costes/gastos',
      params: { category: kind, plotId: 'none', from, to },
    };
  }
}
