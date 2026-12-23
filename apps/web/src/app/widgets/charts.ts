import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { duration, eur, longDate, num } from '../core/format';
import { monthly } from '../core/series';
import { Bars } from '../ui/bars';
import { Tile } from '../ui/tile';

/** Periodo que se está viendo, para la nota de cada bloque. */
const span = (farm: Farm) => {
  const { range, chosen } = farm.figures();
  return chosen ? `${longDate(range.from)} – ${longDate(range.to)}` : 'Últimos 12 meses';
};
/** Filtro de las labores que suma el gráfico. */
const rows = (farm: Farm, more: Record<string, string> = {}) => ({
  ...farm.figures().range,
  ...(farm.plotId() && { plotId: farm.plotId() }),
  ...more,
});
const sum = (rows: { value: number }[]) => rows.reduce((s, m) => s + m.value, 0);

@Component({
  selector: 'mw-hours',
  imports: [Tile, Bars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<mw-tile title="Horas de trabajo" [note]="note()" link="/labores" [query]="query()">
    <p class="figure mb-4 text-3xl">{{ total() }} h</p>
    <mw-bars class="mt-auto" [months]="months()" [describe]="describe" />
  </mw-tile>`,
})
export class HoursWidget {
  private readonly farm = inject(Farm);
  protected readonly months = computed(() =>
    monthly(this.farm.activities(), this.farm.figures().range, (a) => (a.minutes ?? 0) * (a.people ?? 1)),
  );
  protected readonly total = computed(() => num(Math.round(sum(this.months()) / 60)));
  protected readonly note = computed(() => span(this.farm));
  protected readonly query = computed(() => rows(this.farm));
  protected readonly describe = (minutes: number) => duration(minutes);
}

@Component({
  selector: 'mw-irrigation',
  imports: [Tile, Bars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<mw-tile title="Agua de riego" [note]="note()" link="/labores" [query]="query()">
    <p class="figure mb-4 text-3xl">{{ total() }} m³</p>
    <mw-bars
      class="mt-auto"
      color="var(--water)"
      none="No hay riegos registrados."
      [months]="months()"
      [describe]="describe"
    />
  </mw-tile>`,
})
export class IrrigationWidget {
  private readonly farm = inject(Farm);
  protected readonly months = computed(() =>
    monthly(this.farm.activities(), this.farm.figures().range, (a) => (a.liters ?? 0) / 1000),
  );
  protected readonly total = computed(() => num(Math.round(sum(this.months()))));
  protected readonly note = computed(() => span(this.farm));
  protected readonly query = computed(() => rows(this.farm, { kind: 'riego' }));
  protected readonly describe = (m3: number) => `${num(m3)} m³`;
}

@Component({
  selector: 'mw-sales',
  imports: [Tile, Bars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<mw-tile title="Ventas" [note]="note()" link="/ventas" [query]="farm.figures().range">
    <p class="figure text-3xl">{{ eur(paidTotal() + pendingTotal()) }}</p>
    <p class="text-ink-2 mt-1 mb-4 flex flex-wrap gap-x-4 text-sm">
      <span class="flex items-center gap-1.5"
        ><i class="size-2.5 rounded-[2px]" style="background: var(--mark)"></i>Cobrado
        {{ eur(paidTotal()) }}</span
      >
      <span class="flex items-center gap-1.5"
        ><i
          class="size-2.5 rounded-[2px] border"
          style="background: var(--mark-soft); border-color: var(--mark)"
        ></i
        >Pendiente {{ eur(pendingTotal()) }}</span
      >
    </p>
    <mw-bars class="mt-auto" [months]="paid()" [extra]="pending()" [describe]="describe" />
  </mw-tile>`,
})
export class SalesWidget {
  protected readonly farm = inject(Farm);
  protected readonly eur = eur;
  protected readonly note = computed(() =>
    this.farm.plotId() ? `Toda la finca. ${span(this.farm)}` : span(this.farm),
  );
  private readonly orders = computed(() => this.farm.figures().orders ?? []);
  protected readonly paid = computed(() =>
    monthly(this.orders(), this.farm.figures().range, (o) => o.paidCents),
  );
  protected readonly pending = computed(() =>
    monthly(this.orders(), this.farm.figures().range, (o) => o.totalCents - o.paidCents),
  );
  protected readonly paidTotal = computed(() => sum(this.paid()));
  protected readonly pendingTotal = computed(() => sum(this.pending()));
  protected readonly describe = (paid: number, pending: number) =>
    `Cobrado ${eur(paid)}\nPendiente ${eur(pending)}`;
}
