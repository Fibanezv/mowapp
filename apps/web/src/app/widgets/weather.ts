import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { num, weekdayName } from '../core/format';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

/** Racha del día, en km/h, a partir de la que conviene no tratar ni trabajar en altura. */
const STRONG_WIND = 50;

@Component({
  selector: 'mw-weather',
  imports: [Icon, Tile, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mw-tile title="Tiempo" [note]="farm.plot()?.name ?? ''">
      @if (farm.weather(); as w) {
        <div class="mb-3 flex items-end gap-4">
          <p class="figure text-4xl">{{ round(w.temperature) }} °C</p>
          <p class="text-ink-2 text-sm">
            Viento {{ round(w.windKmh) }} km/h<br />Sol de {{ w.sunrise.slice(11) }} a
            {{ w.sunset.slice(11) }}
          </p>
        </div>
        <table class="w-full text-sm tabular-nums">
          <thead class="text-ink-2 text-left">
            <tr>
              <th scope="col" class="py-1 font-normal">Día</th>
              <th scope="col" class="py-1 pl-2 text-right font-normal">Lluvia</th>
              <th scope="col" class="py-1 pl-2 text-right font-normal">Mín.</th>
              <th scope="col" class="py-1 pl-2 text-right font-normal">Máx.</th>
            </tr>
          </thead>
          <tbody>
            @for (d of days(); track d.date) {
              <tr class="border-line border-t">
                <th scope="row" class="py-1.5 text-left font-medium first-letter:uppercase">
                  {{ d.name }}
                  @if (d.min <= 0) {
                    <span class="text-warning flex items-center gap-1 font-semibold whitespace-nowrap"
                      ><mw-icon name="frost" [size]="16" />Helada</span
                    >
                  }
                  @if (d.windMax >= STRONG_WIND) {
                    <span class="text-warning flex items-center gap-1 font-semibold whitespace-nowrap"
                      ><mw-icon name="wind" [size]="16" />Viento {{ round(d.windMax) }} km/h</span
                    >
                  }
                </th>
                <td class="py-1.5 pl-2 text-right align-top whitespace-nowrap">
                  <span class="inline-flex items-center gap-1">
                    @if (d.rainMm >= 1) {
                      <mw-icon class="text-[var(--water)]" name="rain" [size]="16" />
                    }
                    {{ d.rainMm ? num(d.rainMm) + ' mm' : 'No' }}</span
                  >
                </td>
                <td
                  class="py-1.5 pl-2 text-right align-top"
                  [class]="d.min <= 0 ? 'text-warning font-semibold' : ''"
                >
                  {{ round(d.min) }}°
                </td>
                <td class="py-1.5 pl-2 text-right align-top">{{ round(d.max) }}°</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="text-ink-2 mt-auto pt-3 text-xs">
          @if (w.stale) {
            <b>Sin conexión: última previsión guardada.</b>
          }
          Datos de
          <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>
        </p>
      } @else if (!farm.weatherPlot()) {
        <mw-state
          title="Sin ubicación"
          text="La previsión aparece cuando la parcela está dibujada en el mapa."
        />
      } @else if (farm.weatherFailed()) {
        <mw-state
          kind="error"
          title="Sin previsión"
          text="El servicio del tiempo no responde."
          action="Reintentar"
          (act)="farm.retryWeather()"
        />
      } @else {
        <mw-state kind="loading" />
      }
    </mw-tile>
  `,
})
export class WeatherWidget {
  protected readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly STRONG_WIND = STRONG_WIND;
  /** Evita mostrar «-0». */
  protected readonly round = (n: number) => Math.round(n) + 0;
  protected readonly days = computed(() =>
    (this.farm.weather()?.days ?? []).map((d, i) => ({
      ...d,
      name: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : weekdayName(d.date),
    })),
  );
}
