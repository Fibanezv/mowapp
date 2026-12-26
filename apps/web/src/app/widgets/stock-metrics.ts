import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import type { StockFigure, StockFlow } from '@mowapp/shared';
import { longDate, num, price, quantity, todayIso } from '../core/format';
import { asBefore, versus, yearBefore } from '../core/metric';
import { TONE } from '../core/tones';
import { lastYear, monthly, type Period, readPeriod } from '../core/series';
import { inGroup, type StockGroup, stockLevels } from '../core/stock';
import { stockFigures } from '../core/stock-figures';
import { type MetricCard, MetricCards } from '../ui/metric-cards';
import { State } from '../ui/state';
import { PeriodPicker } from './period';

/** Un artículo con lo que hay ahora; en un lote, con lo que queda de él. */
export interface StockNow {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number | null;
}

/** Partes que se nombran en cada tarjeta; las demás van juntas. */
const TOP = 3;
const some = (n: number) => (n === 1 ? '1 artículo' : `${n} artículos`);

/**
 * Lo que entra, lo que sale y lo que queda, de todo el almacén, de una parte, de un artículo o de un lote. Es
 * el mismo bloque en todos los niveles. Los kilos no se suman con los litros: si hay varias unidades, cuenta
 * los movimientos.
 */
@Component({
  selector: 'mw-stock-metrics',
  imports: [MetricCards, PeriodPicker, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'region', 'aria-label': 'Entradas y salidas' },
  template: `
    <header class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-2">
      <div class="min-w-0">
        <h2 class="title text-lg">Entradas y salidas</h2>
        <p class="text-ink-2 text-sm">{{ info() }}</p>
      </div>
      <div class="flex flex-wrap items-end gap-2 max-sm:w-full sm:justify-end">
        @if (!fixed() && items().length > 1) {
          <label class="min-w-0 max-sm:w-full sm:w-56"
            ><span class="sr-only">Artículo</span>
            <select class="field" (change)="choose($event)">
              <option value="">Todos los artículos</option>
              @for (i of items(); track i.id) {
                <option [value]="i.id" [selected]="i.id === itemId()">{{ i.name }}</option>
              }
            </select>
          </label>
        }
        <mw-period
          bare
          label="Fechas"
          [from]="from()"
          [to]="to()"
          [failed]="failed() && !!data.shown()"
          (retry)="retry()"
        />
      </div>
    </header>
    @if (ready()) {
      <mw-metric-cards [cards]="cards()" />
    } @else if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las cifras"
        action="Reintentar"
        (act)="retry()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class StockMetrics {
  readonly items = input.required<StockNow[]>();
  readonly group = input<StockGroup>('all');
  readonly itemId = input('');
  readonly lotId = input('');
  /** Solo lo que va por lotes. */
  readonly lots = input(false, { transform: booleanAttribute });
  readonly from = input('');
  readonly to = input('');
  /** El artículo o el lote no se puede cambiar: es el de la página. */
  readonly fixed = input(false, { transform: booleanAttribute });
  /** Sus movimientos, si tiene los suyos aparte. */
  readonly link = input('/almacen/movimientos');
  private readonly router = inject(Router);

  private readonly range = computed(() => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()));
  private readonly own = computed(() =>
    this.fixed()
      ? { ...(this.lotId() ? { lotId: this.lotId() } : { itemId: this.itemId() }) }
      : ({} as { itemId?: string; lotId?: string }),
  );
  protected readonly data = stockFigures(() => ({ ...this.range(), ...this.own() }));
  private readonly before = stockFigures(() => ({ ...yearBefore(this.range()), ...this.own() }));
  /** Lo movido después de esas fechas, para saber cuánto había al acabarlas. */
  private readonly later = computed((): Period | null => {
    const { to } = this.range();
    const today = todayIso();
    if (to >= today) return null;
    const next = new Date(Date.parse(to) + 86_400_000).toISOString().slice(0, 10);
    return { from: next, to: today };
  });
  private readonly after = stockFigures(() => this.later() && { ...this.later()!, ...this.own() });
  protected readonly ready = computed(() => !!this.data.shown() && (!this.later() || !!this.after.shown()));
  protected readonly failed = computed(() => this.data.failed() || (!!this.later() && this.after.failed()));
  protected retry() {
    this.data.retry();
    if (this.later()) this.after.retry();
  }

  private readonly item = computed(() => this.items().find((i) => i.id === this.itemId()) ?? null);
  protected readonly info = computed(() => {
    const { from, to } = this.data.shown()?.range ?? this.range();
    const names = { all: 'Todo el almacén', material: 'Todo el material', harvest: 'Todos los productos' };
    const what = this.fixed()
      ? ''
      : (this.item()?.name ?? (this.lots() ? 'Todos los lotes' : names[this.group()]));
    return `${what ? `${what}, del` : 'Del'} ${longDate(from)} al ${longDate(to)}`;
  });

  protected readonly cards = computed<MetricCard[]>(() => {
    const { rows: all, range } = this.data.shown()!;
    const item = this.item();
    const mine = (r: StockFigure) =>
      (this.lots() ? !!r.lotId : inGroup(r.category, this.group())) && (!item || r.itemId === item.id);
    const rows = all.filter(mine);
    const old = this.before.shown();
    const prior = asBefore(old, range) ? old!.rows.filter(mine) : [];
    const later = this.later() ? this.after.shown()!.rows.filter(mine) : [];
    const items = item ? [item] : this.items();
    const units = new Set([
      ...items.filter((i) => i.quantity).map((i) => i.unit),
      ...rows.map((r) => r.unit),
    ]);
    const unit = item?.unit ?? (units.size === 1 ? [...units][0]! : null);
    const query = { ...range, ...(!this.fixed() && item && { itemId: item.id }) };

    const flow = (
      title: string,
      icon: MetricCard['icon'],
      flows: StockFlow[],
      none: string,
      kind: string,
      color: string,
    ): MetricCard => {
      const own = rows.filter((r) => flows.includes(r.flow));
      const amount = (r: StockFigure) => (unit ? r.quantity : r.count);
      const months = monthly(own, range, amount).map((m) => ({ ...m, value: Math.max(0, m.value) }));
      const total = own.reduce((s, r) => s + amount(r), 0);
      const write = (n: number) =>
        unit ? quantity(n, unit) : `${num(n, 0)} ${n === 1 ? 'movimiento' : 'movimientos'}`;
      const top = months.reduce((a, b) => (b.value > a.value ? b : a));
      return {
        title,
        icon,
        total: unit ? write(total) : num(total, 0),
        note: !top.value
          ? 'Nada en estas fechas'
          : unit
            ? `Máximo en ${top.label}: ${write(top.value)}`
            : total === 1
              ? 'Movimiento'
              : 'Movimientos',
        legend: [],
        months,
        extra: [],
        beside: [],
        color,
        before: versus(
          total,
          prior.filter((r) => flows.includes(r.flow)).reduce((s, r) => s + amount(r), 0),
          write,
        ),
        none,
        describe: write,
        parts: this.share(own, !!item),
        link: this.link(),
        query: this.fixed() ? {} : { ...query, kind },
      };
    };
    const sale = flow('Ventas', 'sales', ['sale'], 'Sin ventas.', 'salida', TONE.sales);
    const outs: Record<StockGroup, () => MetricCard[]> = {
      all: () => [
        sale,
        flow('Labores y otras salidas', 'work', ['work', 'other'], 'Sin salidas.', 'salida', TONE.work),
      ],
      material: () => [
        flow('Uso en labores', 'work', ['work'], 'Nada gastado en labores.', 'salida', TONE.work),
        flow('Otras salidas', 'exit', ['other', 'sale'], 'Sin otras salidas.', 'salida', TONE.expense),
      ],
      harvest: () => [
        sale,
        flow('Otras salidas', 'exit', ['other', 'work'], 'Sin otras salidas.', 'salida', TONE.expense),
      ],
    };
    return [
      flow('Entradas', 'plus', ['in'], 'Sin entradas.', 'entrada', TONE.harvest),
      ...outs[this.group()](),
      this.left(items, rows, later, range, unit),
    ];
  });

  /** Lo que había al acabar cada mes. Con varias unidades, cuántos artículos tenían algo. */
  private left(
    items: StockNow[],
    rows: StockFigure[],
    later: StockFigure[],
    range: Period,
    unit: string | null,
  ): MetricCard {
    const months = monthly([], range, () => 0);
    const now = todayIso().slice(0, 7);
    const past = months.filter((m) => m.key <= now);
    const known = items.map((i) => {
      const after = later.filter((r) => r.itemId === i.id);
      const end = i.quantity - after.reduce((s, r) => s + (r.flow === 'in' ? r.quantity : -r.quantity), 0);
      const own = rows.filter((r) => r.itemId === i.id);
      return {
        ...i,
        levels: stockLevels(
          end,
          own,
          past.map((m) => m.key),
        ),
      };
    });
    past.forEach((m, n) => {
      m.value = known.reduce((s, i) => s + (unit ? i.levels[n]! : i.levels[n]! > 0 ? 1 : 0), 0);
    });
    const last = past.length - 1;
    const total = past[last]?.value ?? 0;
    const held = known.map((i) => ({ ...i, left: i.levels[last] ?? 0 })).filter((i) => i.left);
    const priced = held.filter((i) => i.unitCost !== null);
    const value = priced.reduce((s, i) => s + i.left * i.unitCost!, 0);
    const write = (n: number) => (unit ? quantity(+n.toFixed(3), unit) : some(n));
    held.sort((a, b) => (unit ? b.left - a.left : a.name.localeCompare(b.name)));
    return {
      title: 'Existencias',
      icon: 'stock',
      total: unit ? write(total) : num(total, 0),
      note: priced.length
        ? `Valor: ${price(+value.toFixed(2))}${priced.length < held.length ? ', sin contar lo que no tiene coste' : ''}`
        : unit
          ? 'Al acabar cada mes'
          : 'Artículos con existencias al acabar cada mes',
      legend: [],
      months,
      extra: [],
      beside: [],
      color: TONE.material,
      none: 'Sin existencias.',
      describe: write,
      parts:
        items.length > 1
          ? [
              ...held.slice(0, TOP).map((i) => ({ name: i.name, text: quantity(i.left, i.unit) })),
              ...(held.length > TOP ? [{ name: 'Los demás', text: some(held.length - TOP) }] : []),
            ]
          : [],
      link: this.fixed()
        ? this.link()
        : this.lots()
          ? '/almacen/lotes/detalle'
          : {
              all: '/almacen/detalle',
              material: '/almacen/material/detalle',
              harvest: '/almacen/productos/detalle',
            }[this.group()],
      query: {},
    };
  }

  /** Por artículos o, si es uno solo, por la parcela o el lote. */
  private share(rows: StockFigure[], single: boolean) {
    const parts = new Map<string, { name: string; quantity: number; count: number; unit: string }>();
    for (const r of rows) {
      const name = !single ? r.item : (r.plot ?? (!this.lotId() && r.lot ? `Lote ${r.lot}` : ''));
      const part = parts.get(name) ?? { name, quantity: 0, count: 0, unit: r.unit };
      part.quantity += r.quantity;
      part.count += r.count;
      parts.set(name, part);
    }
    if (parts.size === 1 && parts.has('')) return [];
    const same = new Set(rows.map((r) => r.unit)).size === 1;
    const all = [...parts.values()].sort((a, b) =>
      same ? b.quantity - a.quantity : b.count - a.count || a.name.localeCompare(b.name),
    );
    return [
      ...all.slice(0, TOP).map((p) => ({
        name: p.name || 'Sin parcela ni lote',
        text: quantity(+p.quantity.toFixed(3), p.unit),
      })),
      ...(all.length > TOP
        ? [
            {
              name: 'Lo demás',
              text: same
                ? quantity(
                    +all
                      .slice(TOP)
                      .reduce((s, p) => s + p.quantity, 0)
                      .toFixed(3),
                    all[0]!.unit,
                  )
                : some(all.length - TOP),
            },
          ]
        : []),
    ];
  }
  protected choose(event: Event) {
    const queryParams = { itemId: (event.target as HTMLSelectElement).value || null };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
