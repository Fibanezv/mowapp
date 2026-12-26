import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { CampaignView } from '@mowapp/shared';
import { areaOf } from '../core/areas';
import { progressOf } from '../core/campaigns';
import { align, place, running } from '../core/compare';
import { Crops } from '../core/crops';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, num, todayIso } from '../core/format';
import { cents, type Place, within } from '../core/place';
import { monthly, readPeriod } from '../core/series';
import { type Line, Lines, STROKES } from '../ui/lines';
import { State } from '../ui/state';
import { Tip } from '../ui/tip';
import { CropPicker } from '../widgets/crop';
import { PlacePicker } from '../widgets/place';

/** Campañas que se comparan, desde la más reciente. */
export const COMPARED = 4;

type MeasureId = 'harvest' | 'work' | 'water' | 'sales' | 'costs' | 'result';
interface Measure {
  id: MeasureId;
  name: string;
  write: (value: number) => string;
}
const unit = (name: string) => (n: number) => `${num(n, Math.abs(n) < 10 ? 1 : 0)} ${name}`;
const kg = unit('kg');
const MEASURES: Measure[] = [
  { id: 'harvest', name: 'Cosecha', write: kg },
  { id: 'work', name: 'Trabajo', write: unit('h') },
  { id: 'water', name: 'Riego', write: unit('m³') },
  { id: 'sales', name: 'Ventas', write: eur },
  { id: 'costs', name: 'Costes', write: eur },
  { id: 'result', name: 'Resultado', write: eur },
];
const add = (values: (number | null)[]) => values.reduce<number>((sum, v) => sum + (v ?? 0), 0);

/** Las campañas superpuestas, mes sobre mes, y lo que se cosechó en cada una. */
@Component({
  selector: 'mw-campaign-comparison',
  imports: [CropPicker, Lines, PlacePicker, State, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <header class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h2 class="title text-lg">Comparación entre campañas</h2>
      <div class="flex flex-wrap items-end gap-2 max-sm:w-full sm:justify-end">
        <mw-crop bare [cropId]="cropId()" (changed)="filter({ cropId: $event })" />
        <mw-place bare [farmId]="farmId()" [plotId]="plotId()" (changed)="filter($event)" />
      </div>
    </header>
    @if (broken()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        action="Reintentar"
        (act)="retry()"
      />
    } @else if (!ready()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else {
      <section class="panel mb-4 overflow-hidden" aria-label="Comparación entre campañas">
        <div
          class="border-line grid grid-cols-2 gap-px border-b bg-(--line) sm:grid-cols-3"
          [class]="cards().length > 4 ? 'xl:grid-cols-6' : cards().length > 3 ? 'xl:grid-cols-4' : ''"
          role="group"
          aria-label="Qué comparar"
        >
          @for (m of cards(); track m.id) {
            <button
              class="flex flex-col items-start border-b-2 px-4 py-3 text-left leading-snug"
              [class]="
                m.id === measure().id
                  ? 'bg-surface border-primary'
                  : 'bg-surface hover:bg-sunken border-transparent'
              "
              [attr.aria-pressed]="m.id === measure().id"
              (click)="picked.set(m.id)"
            >
              <span class="block text-sm" [class]="m.id === measure().id ? 'font-semibold' : 'text-ink-2'">{{
                m.name
              }}</span>
              <span class="figure block text-xl whitespace-nowrap">{{ m.now }}</span>
              @if (m.before) {
                <span class="text-ink-2 block text-xs">{{ m.before }}</span>
              }
            </button>
          }
        </div>
        <div class="p-5">
          <div class="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <ul class="flex flex-wrap gap-x-2 gap-y-1" aria-label="Campañas">
              @for (l of legend(); track l.id) {
                <li>
                  <button
                    class="hover:bg-sunken rounded-plot flex min-h-11 items-center gap-2 px-2 text-sm"
                    [class.opacity-60]="l.hidden"
                    [attr.aria-pressed]="!l.hidden"
                    [attr.title]="l.hidden ? 'Mostrar' : 'Ocultar'"
                    (click)="toggle(l.id)"
                  >
                    <svg width="26" height="8" aria-hidden="true">
                      <line
                        x1="2"
                        y1="4"
                        x2="24"
                        y2="4"
                        stroke-linecap="round"
                        [attr.stroke]="l.color"
                        [attr.stroke-width]="l.width"
                        [attr.stroke-dasharray]="l.dash || null"
                      />
                    </svg>
                    <span class="font-medium" [class.line-through]="l.hidden">{{ l.name }}</span>
                    <span class="text-ink-2 tabular-nums">{{ l.total }}</span>
                  </button>
                </li>
              }
            </ul>
            <div class="flex gap-1" role="group" aria-label="Cómo sumar">
              @for (o of modes; track o.label) {
                <button
                  class="rounded-plot min-h-11 px-3 text-sm font-medium"
                  [class]="summed() === o.on ? 'bg-primary text-on-primary' : 'hover:bg-sunken'"
                  [attr.aria-pressed]="summed() === o.on"
                  (click)="summed.set(o.on)"
                >
                  {{ o.label }}
                </button>
              }
            </div>
          </div>
          <mw-lines
            [lines]="lines()"
            [labels]="axis().labels"
            [write]="measure().write"
            [color]="color()"
            none="Ninguna campaña tiene datos de esto."
          />
          <p class="text-ink-2 mt-4 text-sm">{{ note() }}</p>
        </div>
      </section>
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <section class="panel @container h-full p-5" [attr.aria-label]="'Cosecha por ' + part()">
          <h3 class="title">Cosecha por {{ part() }}</h3>
          <p class="text-ink-2 mb-4 text-sm">Kilos y rendimiento. Cada {{ part() }} tiene su escala.</p>
          <ul class="grid gap-x-8 gap-y-5 @lg:grid-cols-2">
            @for (r of harvest(); track r.name) {
              <li class="min-w-0">
                <h4 class="mb-1.5 font-medium">{{ r.name }}</h4>
                <ul class="flex flex-col gap-1.5 text-sm">
                  @for (c of r.campaigns; track c.name) {
                    <li>
                      <p class="flex justify-between gap-3">
                        <span class="text-ink-2">{{ c.name }}</span>
                        <span class="text-right tabular-nums"
                          ><span class="font-medium">{{ c.kg }}</span>
                          @if (c.yield) {
                            <span class="text-ink-2">, {{ c.yield }}</span>
                          }
                        </span>
                      </p>
                      <div class="bg-sunken mt-0.5 h-2 rounded-[3px]" aria-hidden="true">
                        <div
                          class="h-full rounded-[3px]"
                          [style.background]="c.color"
                          [style.opacity]="c.fade"
                          [style.width.%]="c.share"
                        ></div>
                      </div>
                    </li>
                  }
                </ul>
              </li>
            } @empty {
              <li class="text-ink-2 @lg:col-span-2">No hay cosechas en kilos.</li>
            }
          </ul>
        </section>
        <section class="panel h-full p-5" aria-label="Calendario de cosecha">
          <h3 class="title">Calendario de cosecha</h3>
          <p class="text-ink-2 mb-4 text-sm">Cuanto más intenso el verde, más kilos ese mes.</p>
          @if (harvest().length) {
            <div class="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 text-sm">
              @for (r of harvest(); track r.name) {
                <h4 class="col-span-2 mt-2 font-medium first:mt-0">{{ r.name }}</h4>
                @for (c of r.campaigns; track c.name) {
                  <span class="text-ink-2 truncate">{{ c.name }}</span>
                  <div class="flex gap-0.5">
                    <span class="sr-only">{{ c.when }}</span>
                    @for (cell of c.cells; track $index) {
                      <span
                        class="h-5 min-w-0 flex-1 rounded-[2px]"
                        aria-hidden="true"
                        [class.border]="cell.pending"
                        style="border-color: var(--line)"
                        [style.background]="cell.fill"
                        [mwTip]="cell.tip"
                      ></span>
                    }
                  </div>
                }
              }
              <span></span>
              <ol class="text-ink-2 flex gap-0.5 text-center text-xs" aria-hidden="true">
                @for (l of axis().labels; track $index) {
                  <li class="min-w-0 flex-1">
                    {{ l[0] }}<span class="hidden xl:inline">{{ l.slice(1) }}</span>
                  </li>
                }
              </ol>
            </div>
          } @else {
            <p class="text-ink-2">No hay cosechas en kilos.</p>
          }
        </section>
      </div>
    }
  `,
})
export class CampaignComparison {
  /** Con sus dos fechas y ya empezadas, desde la más reciente. Se usan las primeras. */
  readonly campaigns = input.required<CampaignView[]>();
  readonly farmId = input('');
  readonly plotId = input('');
  readonly cropId = input('');
  private readonly farm = inject(Farm);
  private readonly crops = inject(Crops);
  private readonly router = inject(Router);

  protected readonly picked = signal<MeasureId>('harvest');
  /** Lo que se lleva sumado o lo de cada mes. */
  protected readonly summed = signal(true);
  protected readonly modes = [
    { label: 'Acumulado', on: true },
    { label: 'Por mes', on: false },
  ];
  private readonly hidden = signal<ReadonlySet<string>>(new Set());

  private readonly shown = computed(() =>
    this.campaigns()
      .slice(0, COMPARED)
      .map((c) => ({
        id: c.id,
        view: c,
        name: c.name.replace(/^campaña\s+/i, ''),
        period: readPeriod(c.startDate, c.endDate)!,
      })),
  );
  private readonly slots = Array.from({ length: COMPARED }, (_, i) =>
    figures(() => this.shown()[i]?.period ?? null),
  );
  protected readonly broken = computed(() =>
    this.shown().some((_, i) => this.slots[i]!.failed() && !this.slots[i]!.shown()),
  );
  protected readonly ready = computed(() => this.shown().every((_, i) => !!this.slots[i]!.shown()));
  private readonly place = computed((): Place => ({
    farmId: this.farmId(),
    plotId: this.plotId(),
    cropId: this.cropId(),
  }));
  protected readonly axis = computed(() => align(this.shown().map((c) => c.period)));

  /** Una cantidad por mes en cada campaña, ya colocada en el eje. Lo que no ha llegado queda sin dato. */
  private spread<T extends { month: string }>(i: number, rows: T[], amount: (row: T) => number) {
    const { labels, shifts } = this.axis();
    const today = todayIso().slice(0, 7);
    const values = monthly(rows, this.shown()[i]!.period, amount).map((m) =>
      m.key > today ? null : m.value,
    );
    return place(values, shifts[i]!, labels.length);
  }
  private readonly data = computed(() =>
    this.shown().map((campaign, i) => {
      const { work, sales, costs } = this.slots[i]!.shown()!;
      const own = within(work, this.place());
      const sold = this.spread(i, within(sales ?? [], this.place()), (s) => cents([s]));
      const spent = this.spread(i, within(costs ?? [], this.place()), (c) => c.cents);
      const values: Record<MeasureId, (number | null)[]> = {
        harvest: this.spread(i, own, (w) => w.harvestKg),
        work: this.spread(i, own, (w) => w.minutes / 60),
        water: this.spread(i, own, (w) => w.liters / 1000),
        sales: sold,
        costs: spent,
        result: sold.map((v, m) => (v === null ? null : v - (spent[m] ?? 0))),
      };
      return { ...campaign, own, values };
    }),
  );
  /** Solo lo que cada uno puede ver. */
  private readonly measures = computed(() => {
    const { sales, costs } = this.slots[0]!.shown()!;
    const sees = {
      harvest: true,
      work: true,
      water: true,
      sales: !!sales,
      costs: !!costs,
      result: !!sales && !!costs,
    };
    return MEASURES.filter((m) => sees[m.id]);
  });
  protected readonly measure = computed(
    () => this.measures().find((m) => m.id === this.picked()) ?? this.measures()[0]!,
  );
  protected readonly cards = computed(() => {
    const [now, before] = this.data();
    return this.measures().map((m) => {
      const current = now!.values[m.id];
      // La última puede ir a medias: la anterior se cuenta hasta el mismo mes.
      const last = current.findLastIndex((v) => v !== null);
      const partial = before && before.values[m.id].slice(last + 1).some((v) => v !== null);
      const until = partial ? ` hasta ${this.axis().labels[last]}` : '';
      return {
        ...m,
        now: m.write(add(current)),
        before: before && `${before.name}: ${m.write(add(before.values[m.id].slice(0, last + 1)))}${until}`,
      };
    });
  });
  protected readonly color = computed(() =>
    this.measure().id === 'water' ? 'var(--water)' : STROKES[0]!.color,
  );
  protected readonly legend = computed(() =>
    this.data().map((c, i) => ({
      ...STROKES[i]!,
      color: i ? STROKES[i]!.color : this.color(),
      id: c.id,
      name: c.name,
      hidden: this.hidden().has(c.id),
      total: this.measure().write(add(c.values[this.measure().id])),
    })),
  );
  protected readonly lines = computed(() =>
    this.data().flatMap((c, stroke): Line[] => {
      if (this.hidden().has(c.id)) return [];
      const values = c.values[this.measure().id];
      return [{ name: c.name, stroke, values: this.summed() ? running(values) : values }];
    }),
  );
  protected readonly note = computed(() => {
    const going = this.shown().flatMap((c) => {
      const p = progressOf(c.view, todayIso());
      return p && p.day < p.total ? [`${c.name} lleva ${p.day} de ${p.total} días.`] : [];
    });
    return [
      'Cuenta todo lo hecho entre las fechas de cada campaña, también en los cultivos que duran varios años.',
      ...going,
    ].join(' ');
  });

  /** Con un cultivo elegido, se reparte por parcelas. */
  protected readonly part = computed(() => (this.cropId() ? 'parcela' : 'cultivo'));
  protected readonly harvest = computed(() => {
    const byPlot = !!this.cropId();
    const plots = this.farm.plots();
    const names = new Map((byPlot ? plots : this.crops.list()).map((o) => [o.id, o.name]));
    const keyOf = (w: { plotId: string | null; cropId: string | null }) => (byPlot ? w.plotId : w.cropId);
    const data = this.data().map((c) => ({ ...c, cut: c.own.filter((w) => w.harvestKg > 0) }));
    const keys = [...new Set(data.flatMap((c) => c.cut.map(keyOf)))];
    const { labels } = this.axis();
    return keys
      .map((key) => {
        const parts = data.map((c, i) => {
          const rows = c.cut.filter((w) => keyOf(w) === key);
          return { ...c, rows, months: this.spread(i, rows, (w) => w.harvestKg) };
        });
        const totals = parts.map((p) => add(p.months));
        const top = Math.max(...totals);
        const peak = Math.max(...parts.flatMap((p) => p.months.map((v) => v ?? 0)));
        return {
          name: key ? (names.get(key) ?? 'Archivado') : 'Sin cultivo anotado',
          top,
          campaigns: parts.map((p, i) => {
            // Solo cuenta lo que salió de una parcela con superficie: lo demás subiría el rendimiento.
            const cut = plots.filter((o) => o.areaHa && p.rows.some((w) => w.plotId === o.id));
            const weighed = p.rows.filter((w) => cut.some((o) => o.id === w.plotId));
            return {
              name: p.name,
              kg: totals[i] ? kg(totals[i]) : '–',
              yield: cut.length ? this.farm.perArea(add(weighed.map((w) => w.harvestKg)), areaOf(cut)) : '',
              share: (totals[i]! / top) * 100,
              color: STROKES[i]!.color,
              fade: i ? 1 - i * 0.22 : 1,
              when: p.months.flatMap((v, m) => (v ? [`${labels[m]} ${kg(v)}`] : [])).join(', ') || 'Nada',
              cells: p.months.map((v, m) => ({
                pending: v === null,
                tip: `${labels[m]}, ${p.name}\n${v === null ? 'Sin datos' : kg(v)}`,
                fill: v
                  ? `color-mix(in oklab, var(--mark) ${Math.round(25 + (v / peak) * 75)}%, var(--sunken))`
                  : v === null
                    ? 'transparent'
                    : 'var(--sunken)',
              })),
            };
          }),
        };
      })
      .sort((a, b) => b.top - a.top);
  });

  protected toggle(id: string) {
    const hidden = new Set(this.hidden());
    if (!hidden.delete(id)) hidden.add(id);
    // Siempre queda alguna a la vista.
    if (this.shown().some((c) => !hidden.has(c.id))) this.hidden.set(hidden);
  }
  protected filter(change: Record<string, string>) {
    const queryParams = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
  protected retry() {
    for (const slot of this.slots) if (slot.failed()) slot.retry();
  }
}
