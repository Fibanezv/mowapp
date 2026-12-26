import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WorkFigure } from '@mowapp/shared';
import { figures } from '../core/figures';
import { num, todayIso } from '../core/format';
import { lastYear, type Month, monthly, readPeriod } from '../core/series';
import { Bars } from '../ui/bars';
import { Icon, type IconName } from '../ui/icon';
import { type Lane, Lanes } from '../ui/lanes';
import { State } from '../ui/state';
import { PeriodPicker } from './period';

interface Metric {
  id: 'harvest' | 'hours' | 'water';
  label: string;
  icon: IconName;
  /** Lo que suma cada labor. */
  amount: (w: WorkFigure) => number;
  color: string;
  none: string;
  more: string;
  link: string;
  query: Record<string, string>;
  /** Una cifra de un mes. */
  describe: (value: number) => string;
  /** Un total, sin decimales. */
  write: (value: number) => string;
}
interface Shown extends Metric {
  value: number;
  months: Month[];
}
const sum = (months: Month[]) => months.reduce((s, m) => s + m.value, 0);

/** Cosecha, trabajo y riego por meses, juntos o pulsando la cifra de cada uno. */
@Component({
  selector: 'mw-field-activity',
  imports: [Bars, Icon, Lanes, PeriodPicker, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel @container block', role: 'region', 'aria-label': 'Actividad por meses' },
  styles: `
    .on {
      box-shadow: inset 0 -3px 0 var(--tone);
    }
  `,
  template: `
    <div class="border-line flex flex-col border-b @4xl:flex-row @4xl:items-center @4xl:justify-between">
      <div class="grid grid-cols-2 @lg:grid-cols-4 @4xl:flex" role="group" aria-label="Qué ver en el gráfico">
        <button
          class="flex min-w-0 items-center gap-2 px-3 py-4 text-left font-semibold @lg:px-5"
          [class]="metric() ? 'text-ink-2 hover:text-ink' : 'on'"
          style="--tone: var(--mark)"
          [attr.aria-pressed]="!metric()"
          (click)="chosen.set(null)"
        >
          <mw-icon name="panel" [size]="18" />Resumen
        </button>
        @for (m of metrics(); track m.id) {
          <button
            class="flex min-w-0 flex-col items-start gap-1 px-3 py-4 text-left @lg:px-5 @4xl:min-w-40"
            [class]="m.id === chosen() ? 'on' : 'text-ink-2 hover:text-ink'"
            [style.--tone]="m.color"
            [attr.aria-pressed]="m.id === chosen()"
            (click)="chosen.set(m.id)"
          >
            <span class="flex items-center gap-1.5 text-sm font-medium"
              ><mw-icon class="hidden @lg:block" [name]="m.icon" [size]="18" />{{ m.label }}</span
            >
            <span class="figure text-lg whitespace-nowrap @lg:text-3xl">{{
              data.shown() ? m.write(m.value) : '…'
            }}</span>
          </button>
        }
      </div>
      <mw-period
        class="border-line border-t p-3 @4xl:border-0 @4xl:px-5"
        label="Fechas del gráfico"
        bare
        [from]="from()"
        [to]="to()"
        [failed]="data.failed() && !!data.shown()"
        (retry)="data.retry()"
      />
    </div>
    <div class="p-4 @lg:p-5">
      @if (data.shown()) {
        @if (metric(); as m) {
          <mw-bars tall [color]="m.color" [none]="m.none" [months]="m.months" [describe]="m.describe" />
          <a
            class="text-ink-2 hover:text-ink -mb-3 mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium"
            [routerLink]="m.link"
            [queryParams]="m.query"
            >{{ m.more }}<mw-icon name="right" [size]="16"
          /></a>
        } @else {
          <mw-lanes [lanes]="lanes()" />
        }
      } @else if (data.failed()) {
        <mw-state
          kind="error"
          title="No se han podido cargar las cifras"
          action="Reintentar"
          (act)="data.retry()"
        />
      } @else {
        <mw-state kind="loading" />
      }
    </div>
  `,
})
export class FieldActivity {
  readonly from = input('');
  readonly to = input('');
  /** `null`: las tres a la vez. */
  protected readonly chosen = signal<Metric['id'] | null>(null);
  private readonly period = computed(() => readPeriod(this.from(), this.to()));
  protected readonly data = figures(() => this.period() ?? lastYear(todayIso()));

  protected readonly metrics = computed<Shown[]>(() => {
    const shown = this.data.shown();
    const range = shown?.range ?? lastYear(todayIso());
    const work = shown?.work ?? [];
    const query = { from: range.from, to: range.to };
    const all: Metric[] = [
      {
        id: 'harvest',
        label: 'Cosecha',
        icon: 'harvest',
        amount: (w) => w.harvestKg,
        write: (kg) => `${num(kg, 0)} kg`,
        color: 'var(--mark)',
        none: 'No hay cosechas en kilos en estas fechas.',
        more: 'Ver las cosechas',
        link: '/cosechas',
        query,
        describe: (kg) => `${num(kg, kg < 100 ? 1 : 0)} kg`,
      },
      {
        id: 'hours',
        label: 'Trabajo',
        icon: 'today',
        amount: (w) => w.minutes / 60,
        write: (hours) => `${num(hours, 0)} h`,
        color: 'var(--mark)',
        none: 'No hay horas anotadas en estas fechas.',
        more: 'Ver las labores',
        link: '/labores',
        query,
        describe: (hours) => `${num(hours)} h`,
      },
      {
        id: 'water',
        label: 'Riego',
        icon: 'water',
        amount: (w) => w.liters / 1000,
        write: (m3) => `${num(m3, 0)} m³`,
        color: 'var(--water)',
        none: 'No hay riegos en estas fechas.',
        more: 'Ver los riegos',
        link: '/labores/todas',
        query: { ...query, kind: 'riego' },
        describe: (m3) => `${num(m3)} m³`,
      },
    ];
    return all.map((m) => {
      const months = monthly(work, range, m.amount);
      return { ...m, months, value: sum(months) };
    });
  });
  protected readonly metric = computed(() => this.metrics().find((m) => m.id === this.chosen()) ?? null);

  protected readonly lanes = computed(() =>
    this.metrics().map((m): Lane => {
      const top = m.months.reduce((a, b) => (b.value > a.value ? b : a));
      return {
        ...m,
        name: m.label,
        note: top.value ? `Máximo en ${top.label}: ${m.describe(top.value)}` : 'Nada en estas fechas',
      };
    }),
  );
}
