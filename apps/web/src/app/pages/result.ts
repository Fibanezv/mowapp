import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CostSummary, Page } from '@mowapp/shared';
import { PALE, TONE } from '../core/tones';
import { areaOf } from '../core/areas';
import { Crops } from '../core/crops';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, longDate, money, num, todayIso } from '../core/format';
import { type Place, within } from '../core/place';
import { live } from '../core/records';
import { lastYear, monthly, type Period, readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Bars } from '../ui/bars';
import { type Column, DataTable } from '../ui/data-table';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { PeriodPicker } from '../widgets/period';
import { PlacePicker } from '../widgets/place';
import { CostsEditors } from './costs-editors';
import { ExpenseList } from './expense-list';

/** Ventas y costes de una finca, una parcela, un cultivo o toda la empresa, en céntimos. */
interface Account {
  name: string;
  areaHa: number;
  paid: number;
  pending: number;
  labour: number;
  inputs: number;
  expenses: number;
  /** Lo que no es de ninguna parcela. Solo cuenta en toda la empresa. */
  general: number;
}
type Row = Parameters<typeof within>[0][number];
interface Line {
  label: string;
  cents: number;
  /** Suma de las que lleva debajo. */
  total?: boolean;
  /** Color con el que sale en el gráfico. */
  fill?: string;
  edge?: string;
}

const sold = (a: Account) => a.paid + a.pending;
const spent = (a: Account) => a.labour + a.inputs + a.expenses + a.general;
const some = (cents: number) => (cents ? eur(cents) : '–');

/** La cuenta de una finca, una parcela, un cultivo o una campaña: lo vendido, lo que ha costado y lo que queda. */
@Component({
  selector: 'mw-result',
  imports: [Bars, DataTable, ExpenseList, Icon, PeriodPicker, PlacePicker, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <header class="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <p class="text-ink-2">{{ span() }}</p>
      <div class="flex flex-wrap items-end gap-2 max-sm:w-full sm:justify-end">
        @if (plots()) {
          <mw-place
            bare
            [fixed]="!open()"
            [farmId]="farmId()"
            [plotId]="plotId()"
            (changed)="filter($event)"
          />
        }
        @if (!dates()) {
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
    @if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido calcular el resultado"
        action="Reintentar"
        (act)="data.retry(); costs.reload()"
      />
    } @else if (!ready()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else {
      <div class="mb-4 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <section class="panel flex min-w-0 flex-col p-5" aria-label="Resultado por meses">
          <h2 class="title mb-5">{{ sees().sales && sees().costs ? 'Ventas y costes' : title() }} por mes</h2>
          <mw-bars
            class="mt-auto"
            tall
            none="Sin ventas ni costes en estas fechas."
            [months]="chart().paid"
            [extra]="chart().pending"
            [beside]="chart().spent"
            [describe]="describe"
          />
        </section>
        <section class="panel p-5" [attr.aria-label]="title()">
          <h2 class="title">{{ title() }}</h2>
          <p class="figure mt-1 text-3xl whitespace-nowrap" [class.text-danger]="total() < 0">
            {{ money(total()) }}
          </p>
          <dl class="mt-4 text-sm">
            @for (l of lines(); track l.label) {
              <div
                class="border-line flex items-center gap-2 border-t py-2.5"
                [class]="l.total ? 'font-semibold' : 'pl-4'"
              >
                <dt class="flex min-w-0 flex-1 items-center gap-2">
                  @if (l.fill) {
                    <i
                      class="size-2.5 shrink-0 rounded-[2px] border"
                      [style.background]="l.fill"
                      [style.border-color]="l.edge"
                    ></i>
                  }
                  {{ l.label }}
                </dt>
                <dd class="whitespace-nowrap tabular-nums">{{ money(l.cents) }}</dd>
              </div>
            }
          </dl>
          @if (perArea(); as text) {
            <p class="text-ink-2 border-line border-t pt-3 text-sm">{{ text }}</p>
          }
        </section>
      </div>
      @if (unpriced(); as text) {
        <p class="panel mb-4 px-5 py-3">
          {{ text }}
          <a
            class="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
            routerLink="/costes"
            >Ver qué falta</a
          >
        </p>
      }
      @if (rows().items.length > 1) {
        <section class="panel mb-4" aria-labelledby="resultado-parcelas">
          <h2 id="resultado-parcelas" class="title border-line border-b px-5 py-4">Por parcela</h2>
          <mw-table
            file="Resultado por parcela"
            caption="Resultado por parcela"
            [columns]="columns()"
            [page]="rows()"
            [paged]="false"
          />
        </section>
      }
      @if (sees().costs) {
        <section class="panel" aria-labelledby="resultado-gastos">
          <header
            class="border-line flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-5 py-3"
          >
            <h2 id="resultado-gastos" class="title">Gastos</h2>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                class="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                routerLink="/costes/gastos"
                [queryParams]="filters()"
                >Buscar por texto o tipo</a
              >
              <button class="btn btn-primary" (click)="editors.expense(undefined, '', only())">
                <mw-icon name="plus" />Anotar gasto
              </button>
            </div>
          </header>
          <mw-expenses empty="Sin gastos anotados en estas fechas" [filters]="filters()" />
        </section>
      }
      <p class="text-ink-2 mt-3 max-w-prose text-sm">
        @if (sees().sales) {
          {{
            whole()
              ? 'Las ventas son todas las de estas fechas; en la tabla solo salen las que son de una parcela, por su lote o porque se indica en el pedido.'
              : 'Las ventas son las de ' +
                (cropId() ? 'este cultivo' : 'aquí') +
                ', por el lote vendido o porque se indica en el pedido.'
          }}
        }
        @if (sees().costs) {
          La mano de obra y el material salen de las labores. Los costes generales
          {{ whole() ? 'cuentan en el total, pero no se reparten por parcelas.' : 'no se reparten.' }}
        }
        @if (cropId()) {
          Lo que se anotó sin indicar el cultivo no se cuenta.
        }
      </p>
    }
  `,
})
export class Result {
  readonly farmId = input('');
  readonly plotId = input('');
  readonly cropId = input('');
  /** Fechas de una campaña: no se pueden cambiar. */
  readonly dates = input<Period | null>(null);
  /** Deja elegir una parcela de la finca o, si no hay finca fija, cualquiera. */
  readonly plots = input(true);
  readonly from = input('');
  readonly to = input('');
  protected readonly editors = inject(CostsEditors);
  private readonly farm = inject(Farm);
  private readonly crops = inject(Crops);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly money = money;
  protected readonly sees = computed(() => ({
    sales: this.farm.seesSales(),
    costs: this.session.can('costs.manage'),
  }));
  private readonly period = computed(
    () => this.dates() ?? readPeriod(this.from(), this.to()) ?? lastYear(todayIso()),
  );
  /** La ficha no es de un sitio: se puede elegir cualquiera. */
  protected readonly open = computed(() => !!this.cropId() || !!this.dates());
  private readonly place = computed((): Place => ({
    ...(this.cropId() && { cropId: this.cropId() }),
    ...(this.plotId() ? { plotId: this.plotId() } : this.farmId() && { farmId: this.farmId() }),
  }));
  protected readonly whole = computed(() => !Object.keys(this.place()).length);
  /** Lo que admite la lista de gastos. */
  protected readonly filters = computed((): Record<string, string> => ({
    ...this.place(),
    ...this.period(),
  }));
  protected readonly span = computed(() => {
    const { from, to } = this.period();
    return `Del ${longDate(from)} al ${longDate(to)}`;
  });

  /** Por meses. Lo que ha costado cada cosa se pide aparte. */
  protected readonly data = figures(() => this.period());
  protected readonly costs = live<CostSummary>(() =>
    this.sees().costs ? { url: '/api/v1/costs', params: { ...this.period() } } : undefined,
  );
  private readonly summary = linkedSignal<CostSummary | null, CostSummary | null>({
    source: computed(() => (this.costs.hasValue() ? this.costs.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  protected readonly ready = computed(() => !!this.data.shown() && (!this.sees().costs || !!this.summary()));
  protected readonly failed = computed(
    () => (this.data.failed() && !this.data.shown()) || (this.costs.status() === 'error' && !this.summary()),
  );

  protected readonly chart = computed(() => {
    const { sales, costs, range } = this.data.shown()!;
    const own = within(sales ?? [], this.place());
    return {
      paid: monthly(own, range, (s) => s.paidCents),
      pending: monthly(own, range, (s) => s.pendingCents),
      spent: monthly(within(costs ?? [], this.place()), range, (c) => c.cents),
    };
  });
  protected readonly describe = (paid: number, pending: number, spent: number) =>
    [
      ...(this.sees().sales ? [`Cobrado ${eur(paid)}`, `Pendiente ${eur(pending)}`] : []),
      ...(this.sees().costs ? [`Costes ${eur(spent)}`] : []),
    ].join('\n');

  private readonly own = computed(() => {
    const { farmId, plotId, cropId } = this.place();
    const plots = this.farm
      .sites()
      .filter((s) => !farmId || s.id === farmId)
      .flatMap((s) => s.plots)
      .filter((p) => !plotId || p.id === plotId);
    if (!cropId) return plots;
    // De un cultivo, las parcelas donde está y las que tienen ventas o costes suyos en estas fechas.
    const name = this.crops.list().find((c) => c.id === cropId)?.name;
    const rows = [...(this.data.shown()?.sales ?? []), ...(this.summary()?.rows ?? [])];
    return plots.filter((p) => p.crop === name || within<Row>(rows, { cropId, plotId: p.id }).length);
  });
  protected readonly account = computed(() => {
    const general = this.whole() ? (this.summary()?.general ?? []) : [];
    return {
      ...this.read('', areaOf(this.own()), this.place()),
      general: general.reduce((sum, g) => sum + g.cents, 0),
    };
  });
  protected readonly title = computed(() =>
    !this.sees().costs ? 'Ventas' : this.sees().sales ? 'Resultado' : 'Costes',
  );
  protected readonly total = computed(() => this.balance(this.account()));
  protected readonly lines = computed<Line[]>(() => {
    const a = this.account();
    return [
      ...(this.sees().sales
        ? [
            { label: 'Ventas', cents: sold(a), total: true },
            { label: 'Cobrado', cents: a.paid, fill: TONE.sales, edge: TONE.sales },
            { label: 'Pendiente de cobro', cents: a.pending, fill: PALE, edge: TONE.sales },
          ]
        : []),
      ...(this.sees().costs
        ? [
            { label: 'Costes', cents: spent(a), total: true, fill: TONE.costs, edge: TONE.costs },
            { label: 'Mano de obra', cents: a.labour },
            { label: 'Material usado', cents: a.inputs },
            { label: this.whole() ? 'Gastos de parcelas' : 'Gastos', cents: a.expenses },
            ...(this.whole() ? [{ label: 'Costes generales', cents: a.general }] : []),
          ]
        : []),
    ];
  });
  protected readonly perArea = computed(() => {
    const a = this.account();
    return a.areaHa ? `${this.each(a)} por ${this.metres() ? 'metro cuadrado' : 'hectárea'}` : '';
  });
  private readonly metres = computed(() => this.session.view()?.organization.areaUnit === 'm2');

  protected readonly rows = computed((): Page<Account> => {
    const items = this.plotId()
      ? []
      : this.own()
          .map((p) => this.read(p.name, p.areaHa ?? 0, { ...this.place(), plotId: p.id }))
          .sort((a, b) => this.balance(b) - this.balance(a) || a.name.localeCompare(b.name));
    return { items, total: items.length, page: 1, pageSize: Math.max(1, items.length) };
  });
  protected readonly columns = computed<Column<Account>[]>(() => [
    { label: 'Parcela', text: (a) => a.name },
    ...(this.sees().sales
      ? [
          {
            label: 'Cobrado',
            raw: (a: Account) => a.paid / 100,
            numeric: true,
            text: (a: Account) => some(a.paid),
          },
          {
            label: 'Pendiente',
            raw: (a: Account) => a.pending / 100,
            numeric: true,
            text: (a: Account) => some(a.pending),
          },
        ]
      : []),
    ...(this.sees().costs
      ? [
          {
            label: 'Mano de obra',
            raw: (a: Account) => a.labour / 100,
            numeric: true,
            text: (a: Account) => some(a.labour),
          },
          {
            label: 'Material',
            raw: (a: Account) => a.inputs / 100,
            numeric: true,
            text: (a: Account) => some(a.inputs),
          },
          {
            label: 'Gastos',
            raw: (a: Account) => a.expenses / 100,
            numeric: true,
            text: (a: Account) => some(a.expenses),
          },
        ]
      : []),
    {
      label: this.title(),
      main: true,
      raw: (a) => this.balance(a) / 100,
      numeric: true,
      text: (a) => eur(this.balance(a)),
    },
    {
      label: this.metres() ? 'Por m²' : 'Por hectárea',
      numeric: true,
      text: (a) => (a.areaHa ? this.each(a) : '–'),
    },
  ]);
  /** Con la hora o un producto sin precio, el coste sale más bajo de lo que es. */
  protected readonly unpriced = computed(() => {
    const { activities, items } = this.summary()?.missing ?? { activities: 0, items: [] };
    const list = [
      activities && `${num(activities)} ${activities === 1 ? 'labor' : 'labores'} con horas sin precio`,
      items.length && `${num(items.length)} ${items.length === 1 ? 'material' : 'materiales'} sin coste`,
    ].filter(Boolean);
    return list.length ? `El coste real puede ser mayor: en la empresa hay ${list.join(' y ')}.` : '';
  });
  /** Parcela con la que se anota un gasto, si no hay duda de cuál es. */
  protected readonly only = computed(() => {
    const own = this.own();
    return own.length === 1 ? own[0]!.id : '';
  });

  private balance(a: Account) {
    return sold(a) - spent(a) * (this.sees().sales ? 1 : -1);
  }
  private each(a: Account) {
    // Por metro son céntimos: ahí hacen falta los decimales.
    return this.metres()
      ? money(this.balance(a) / a.areaHa / 10_000)
      : eur(Math.round(this.balance(a) / a.areaHa));
  }
  private read(name: string, areaHa: number, place: Place): Account {
    const sales = within(this.data.shown()?.sales ?? [], place);
    const costs = within(this.summary()?.rows ?? [], place);
    const add = <T>(rows: T[], cents: (row: T) => number) => rows.reduce((sum, r) => sum + cents(r), 0);
    return {
      name,
      areaHa,
      paid: add(sales, (s) => s.paidCents),
      pending: add(sales, (s) => s.pendingCents),
      labour: add(costs, (c) => c.labourCents),
      inputs: add(costs, (c) => c.inputsCents),
      expenses: add(costs, (c) => c.expensesCents),
      general: 0,
    };
  }
  protected filter({ farmId, plotId }: { farmId: string; plotId: string }) {
    void this.router.navigate([], {
      queryParams: { ...(this.open() && { farmId: farmId || null }), plotId: plotId || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
