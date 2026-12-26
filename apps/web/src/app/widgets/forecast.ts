import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Weather } from '@mowapp/shared';
import { num, weekdayName } from '../core/format';
import type { Site } from '../core/sites';
import { placeOf, STRONG_WIND, whole, windFrom } from '../core/weather';
import { Icon } from '../ui/icon';
import { SKY_LABELS, SkyIcon } from '../ui/sky-icon';
import { State } from '../ui/state';
import { WeatherSource } from './weather';

const mm = (n: number) => `${num(n)} mm`;

/** El tiempo de una finca o de una parcela: ahora y los próximos diez días. La helada y el viento fuerte llevan su icono. */
@Component({
  selector: 'mw-forecast',
  imports: [Icon, SkyIcon, State, WeatherSource],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    @if (weather(); as w) {
      <div class="flex items-center gap-3">
        <mw-sky [sky]="w.sky" [night]="!w.isDay" [size]="44" />
        <p class="figure text-3xl whitespace-nowrap">{{ round(w.temperature) }} °C</p>
        <p class="min-w-0 text-sm leading-snug">
          <span class="block font-medium">{{ labels[w.sky] }}</span>
          <span class="text-ink-2">Sensación de {{ round(w.feelsLike) }} °C</span>
        </p>
      </div>
      <dl class="mt-3 grid grid-cols-4 gap-x-2 text-xs">
        @for (f of facts(); track f.label) {
          <div class="flex min-w-0 flex-col-reverse">
            <dt class="text-ink-2">{{ f.label }}</dt>
            <dd class="text-sm font-semibold whitespace-nowrap tabular-nums">{{ f.text }}</dd>
          </div>
        }
      </dl>
      <table class="mt-3 w-full text-sm tabular-nums">
        <caption class="sr-only">
          Previsión por días
        </caption>
        <thead>
          <tr class="text-ink-2 text-xs">
            <th class="pb-1 text-left font-normal" scope="col">Día</th>
            <th class="pb-1 pl-2 text-left font-normal" scope="col">Mín. y máx.</th>
            <th class="pb-1 pl-2 text-right font-normal" scope="col">Lluvia</th>
            <th class="hidden pb-1 pl-2 text-right font-normal @md:table-cell" scope="col">Prob.</th>
            <th class="pb-1 pl-2 text-right font-normal" scope="col">Racha</th>
          </tr>
        </thead>
        <tbody>
          @for (d of days(); track d.date) {
            <tr class="border-line h-7 border-t">
              <th class="text-left font-medium whitespace-nowrap" scope="row">
                <span class="flex items-center gap-1.5"
                  ><mw-sky [sky]="d.sky" [size]="20" /><span class="first-letter:uppercase">{{ d.name }}</span
                  ><span class="sr-only">, {{ labels[d.sky] }}</span></span
                >
              </th>
              <td class="w-2/5 pl-2">
                <span class="flex items-center gap-1.5">
                  <span
                    class="flex w-10 shrink-0 items-center justify-end gap-0.5"
                    [class]="d.min <= 0 ? 'text-warning font-semibold' : 'text-ink-2'"
                  >
                    @if (d.min <= 0) {
                      <mw-icon name="frost" title="Helada" [size]="13" /><span class="sr-only">Helada, </span>
                    }
                    {{ round(d.min) }}°</span
                  >
                  <span class="bg-sunken relative h-1.5 flex-1 rounded-[3px]" aria-hidden="true"
                    ><span
                      class="absolute inset-y-0 rounded-[3px]"
                      style="background: var(--mark)"
                      [style.left.%]="d.left"
                      [style.width.%]="d.width"
                    ></span
                  ></span>
                  <span class="w-6 shrink-0 font-semibold">{{ round(d.max) }}°</span>
                </span>
              </td>
              <td
                class="pl-2 text-right whitespace-nowrap"
                [class]="d.rainMm < 1 ? 'text-ink-2' : 'font-semibold'"
              >
                {{ d.rainMm < 0.1 ? '–' : mm(d.rainMm) }}
              </td>
              <td class="text-ink-2 hidden pl-2 text-right @md:table-cell">{{ round(d.rainChance) }} %</td>
              <td
                class="pl-2 whitespace-nowrap"
                [class]="d.gustMax >= strong ? 'text-warning font-semibold' : ''"
              >
                <span class="flex items-center justify-end gap-1">
                  @if (d.gustMax >= strong) {
                    <mw-icon name="wind" title="Viento fuerte" [size]="13" /><span class="sr-only"
                      >Viento fuerte,
                    </span>
                  }
                  {{ round(d.gustMax) }} km/h</span
                >
              </td>
            </tr>
          }
        </tbody>
      </table>
      <p class="text-ink-2 mt-2 flex flex-wrap gap-x-1 text-xs">
        {{ info() }}
        <mw-weather-source />
      </p>
    } @else if (!plot()) {
      <mw-state
        title="Falta dibujar una parcela"
        text="La previsión aparece cuando hay una parcela dibujada en el mapa."
      />
    } @else if (resource.status() === 'error') {
      <mw-state
        kind="error"
        title="El servicio del tiempo no responde"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class Forecast {
  readonly site = input.required<Site>();
  protected readonly labels = SKY_LABELS;
  protected readonly strong = STRONG_WIND;
  protected readonly round = whole;
  protected readonly mm = mm;
  protected readonly plot = computed(() => placeOf(this.site()));
  private readonly plotId = computed(() => this.plot()?.id);
  protected readonly resource = httpResource<Weather>(() => {
    const id = this.plotId();
    return id ? `/api/v1/weather/${id}` : undefined;
  });
  protected readonly weather = computed(() => (this.resource.hasValue() ? this.resource.value() : null));

  protected readonly info = computed(() => {
    const w = this.weather()!;
    const at = new Date(w.fetchedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return `${this.plot()!.name}, ${at}${w.stale ? ', sin conexión' : ''}.`;
  });
  protected readonly facts = computed(() => {
    const w = this.weather()!;
    return [
      { label: 'Viento', text: `${whole(w.windKmh)} km/h ${windFrom(w.windDirection)}` },
      { label: 'Humedad', text: `${whole(w.humidity)} %` },
      { label: 'Suelo', text: w.soilTemperature === null ? '–' : `${whole(w.soilTemperature)} °C` },
      { label: 'Lluvia, 7 días', text: mm(w.pastRainMm) },
    ];
  });
  /** Las barras de temperatura comparten escala, para comparar los días a la vista. */
  protected readonly days = computed(() => {
    const { days } = this.weather()!;
    const low = Math.min(...days.map((d) => d.min));
    const range = Math.max(...days.map((d) => d.max)) - low || 1;
    return days.map((d, i) => ({
      ...d,
      name: i ? `${weekdayName(d.date)} ${Number(d.date.slice(8))}` : 'hoy',
      left: ((d.min - low) / range) * 100,
      width: ((d.max - d.min) / range) * 100,
    }));
  });
}
