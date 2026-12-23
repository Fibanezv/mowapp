import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ACTIVITY_LABELS } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, longDate, num } from '../core/format';
import { CropSwatch } from '../ui/crop';
import { State } from '../ui/state';
import { AerialWidget } from '../widgets/aerial';
import { WaterWidget } from '../widgets/water';
import { WheelWidget } from '../widgets/wheel';

@Component({
  selector: 'mw-plots',
  imports: [AerialWidget, WheelWidget, WaterWidget, CropSwatch, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="wide mb-4 text-3xl md:text-4xl">Parcelas</h1>
    @if (farm.data()) {
      <div class="grid gap-1.5 lg:h-[34rem] lg:grid-cols-[1fr_22rem]">
        <mw-aerial class="rounded-plot h-[60vw] lg:h-full" />
        <ul class="bg-surface rounded-plot overflow-auto">
          @for (p of farm.plots(); track p.id) {
            <li class="border-line border-b last:border-0">
              <button
                class="hover:bg-sunken flex min-h-[4.2rem] w-full items-stretch gap-3 text-left"
                [class.bg-sunken]="farm.plotId() === p.id"
                [attr.aria-pressed]="farm.plotId() === p.id"
                (click)="farm.toggle(p.id)"
              >
                <mw-crop-swatch
                  class="rounded-none! transition-[width] duration-200"
                  [class]="farm.plotId() === p.id ? 'w-16' : 'w-10'"
                  [crop]="p.crop"
                />
                <span class="flex-1 self-center py-2 leading-tight"
                  ><b class="block">{{ p.name }}</b
                  ><span class="text-ink-2 text-sm">{{ p.crop }}</span></span
                >
                <span class="self-center pr-4 font-semibold tabular-nums">{{ num(p.areaHa ?? 0) }} ha</span>
              </button>
            </li>
          }
        </ul>
      </div>
      @if (farm.plot(); as p) {
        <div class="mt-1.5 grid auto-rows-[27rem] gap-1.5 lg:grid-cols-[1.2fr_1fr_1fr]">
          <section class="bg-surface rounded-plot overflow-auto p-4">
            <h2 class="wide text-xl">Historial de {{ p.name }}</h2>
            <p class="text-ink-2">
              {{ p.variety ? p.variety + ', ' : '' }}desde
              {{ p.plantedAt ? longDate(p.plantedAt) : 'fecha sin anotar' }}
            </p>
            <ol class="mt-3">
              @for (a of history(); track a.id) {
                <li class="border-line grid grid-cols-[6.5rem_1fr_auto] gap-3 border-t py-2.5">
                  <span class="text-ink-2 tabular-nums">{{ longDate(a.date) }}</span>
                  <span
                    ><b>{{ labels[a.kind] }}</b> {{ a.notes }}</span
                  >
                  <span class="tabular-nums">{{ amount(a) }}</span>
                </li>
              } @empty {
                <li>
                  <mw-state
                    title="Sin labores este año"
                    text="Lo que se registre en esta parcela aparecerá aquí."
                  />
                </li>
              }
            </ol>
          </section>
          <mw-wheel class="rounded-plot overflow-hidden" />
          <mw-water class="rounded-plot overflow-hidden" />
        </div>
      } @else {
        <p class="text-ink-2 mt-4">
          Elige una parcela en el plano o en la lista para ver su historial, sus horas y su agua.
        </p>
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
  protected readonly history = computed(() => this.farm.activities().slice(0, 14));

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
