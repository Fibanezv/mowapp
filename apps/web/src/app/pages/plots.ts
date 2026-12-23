import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ACTIVITY_LABELS } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, longDate, num } from '../core/format';
import { PlotPlan } from '../ui/plot-drawing';
import { State } from '../ui/state';
import { HoursWidget, IrrigationWidget } from '../widgets/charts';
import { FarmPlan } from '../widgets/farm-plan';

@Component({
  selector: 'mw-plots',
  imports: [FarmPlan, HoursWidget, IrrigationWidget, PlotPlan, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="title mb-5 text-2xl">Parcelas</h1>
    @if (farm.data()) {
      <div class="grid gap-4 lg:grid-cols-[1fr_21rem]">
        <section class="panel" aria-label="Plano de la finca">
          <mw-farm-plan class="h-72 lg:h-[34rem]" />
        </section>
        <ul class="panel overflow-auto lg:h-[calc(34rem+2px)]">
          @for (s of farm.scene().shapes; track s.plot.id) {
            <li class="border-line border-b last:border-0">
              <button
                class="flex min-h-[4.2rem] w-full items-center gap-3 px-4 py-2 text-left"
                [class]="farm.plotId() === s.plot.id ? 'bg-accent text-on-accent' : 'hover:bg-sunken'"
                [attr.aria-pressed]="farm.plotId() === s.plot.id"
                (click)="farm.toggle(s.plot.id)"
              >
                <mw-plot-plan class="h-11 w-14" [shape]="s" [scale]="3" />
                <span class="min-w-0 flex-1 leading-snug"
                  ><span class="block font-medium">{{ s.plot.name }}</span
                  ><span class="text-sm opacity-80">{{ s.plot.crop ?? 'Sin cultivo' }}</span></span
                >
                <span class="text-sm whitespace-nowrap tabular-nums">{{ num(s.plot.areaHa ?? 0) }} ha</span>
              </button>
            </li>
          }
        </ul>
      </div>
      @if (shape(); as s) {
        <section
          class="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]"
          [attr.aria-label]="'Ficha de ' + s.plot.name"
        >
          <div class="panel p-5">
            <h2 class="title text-xl">{{ s.plot.name }}</h2>
            <mw-plot-plan class="my-4 h-64" [shape]="s" [scale]="0.8" />
            <dl class="text-sm">
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f[0] }}</dt>
                  <dd class="text-right font-medium">{{ f[1] }}</dd>
                </div>
              }
            </dl>
          </div>
          <div class="grid content-start gap-4 md:grid-cols-2">
            <mw-hours />
            <mw-irrigation />
            <div class="panel p-5 md:col-span-2">
              <h2 class="title mb-2">Últimas labores</h2>
              <ol>
                @for (a of history(); track a.id) {
                  <li class="border-line grid grid-cols-[6.5rem_1fr_auto] gap-3 border-t py-2 text-sm">
                    <span class="text-ink-2 tabular-nums">{{ longDate(a.date) }}</span>
                    <span
                      ><span class="font-medium">{{ labels[a.kind] }}.</span> {{ a.notes }}</span
                    >
                    <span class="tabular-nums">{{ amount(a) }}</span>
                  </li>
                } @empty {
                  <li>
                    <mw-state
                      title="Sin labores este año"
                      text="Las que registres en esta parcela aparecerán aquí."
                    />
                  </li>
                }
              </ol>
            </div>
          </div>
        </section>
      } @else {
        <p class="text-ink-2 mt-4">Elige una parcela para ver su ficha.</p>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se han podido cargar las parcelas"
        text="Comprueba que el servidor está en marcha."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class PlotsPage {
  protected readonly farm = inject(Farm);
  protected readonly labels = ACTIVITY_LABELS;
  protected readonly num = num;
  protected readonly longDate = longDate;
  protected readonly shape = computed(
    () => this.farm.scene().shapes.find((s) => s.plot.id === this.farm.plotId()) ?? null,
  );
  protected readonly history = computed(() => this.farm.activities().slice(0, 8));
  protected readonly facts = computed(() => {
    const p = this.shape()?.plot;
    if (!p) return [];
    return [
      ['Cultivo', p.crop ?? 'Sin cultivo'],
      ['Variedad', p.variety ?? 'Sin anotar'],
      ['Plantado el', p.plantedAt ? longDate(p.plantedAt) : 'Sin anotar'],
      ['Superficie', `${num(p.areaHa ?? 0)} ha`],
      ['Lugar', p.location ?? 'Sin anotar'],
    ];
  });

  protected amount(a: {
    liters: number | null;
    quantity: number | null;
    unit: string | null;
    minutes: number | null;
  }) {
    if (a.liters) return `${num(a.liters / 1000)} m³`;
    if (a.quantity) return `${num(a.quantity)} ${a.unit ?? ''}`;
    return a.minutes ? duration(a.minutes) : '';
  }
}
