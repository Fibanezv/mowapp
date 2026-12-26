import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Weather } from '@mowapp/shared';
import { num, weekdayName } from '../core/format';
import type { Site } from '../core/sites';
import { alertsOf, placeOf, whole } from '../core/weather';
import { Icon } from '../ui/icon';
import { SKY_LABELS, SkyIcon } from '../ui/sky-icon';

const DAYS = 6;

/**
 * El tiempo de una finca, en la primera de sus parcelas que esté dibujada. Ocupa una franja: ahora y los próximos días, con
 * un icono en los que hay helada o viento fuerte.
 */
@Component({
  selector: 'mw-weather',
  imports: [Icon, SkyIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col justify-center px-4 py-2.5' },
  template: `
    <h3 class="sr-only">Tiempo</h3>
    @if (weather(); as w) {
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div class="flex shrink-0 items-center gap-2.5 @2xl/farm:w-61">
          <mw-sky [sky]="w.sky" [night]="!w.isDay" [size]="40" />
          <p class="figure text-2xl whitespace-nowrap">
            <span class="sr-only">{{ labels[w.sky] }}, </span>{{ round(w.temperature) }} °C
          </p>
          <p class="text-ink-2 text-xs leading-snug">
            Viento<span class="block whitespace-nowrap">{{ round(w.windKmh) }} km/h</span>
          </p>
        </div>
        <!-- Los días que no caben en una fila quedan ocultos a la vista. -->
        <ol class="flex h-10 min-w-48 flex-1 flex-wrap justify-between gap-x-3 gap-y-4 overflow-hidden">
          @for (d of days(); track d.date) {
            <li>
              <span class="sr-only">{{ d.label }}</span>
              <span class="flex h-10 items-center gap-1.5" aria-hidden="true" [title]="d.label">
                <mw-sky [sky]="d.sky" [size]="26" />
                <span class="text-xs leading-snug"
                  ><span class="flex items-center gap-1"
                    ><span class="text-ink-2 first-letter:uppercase">{{ d.name }}</span>
                    @for (a of d.alerts; track a.icon) {
                      <mw-icon class="text-warning" [name]="a.icon" [size]="14" />
                    }</span
                  ><span class="flex gap-1 tabular-nums"
                    ><b class="font-semibold">{{ round(d.max) }}°</b>
                    <span [class]="d.min <= 0 ? 'text-warning font-semibold' : 'text-ink-2'"
                      >{{ round(d.min) }}°</span
                    ></span
                  ></span
                >
              </span>
            </li>
          }
        </ol>
      </div>
      @if (w.stale) {
        <p class="mt-1.5 text-xs font-semibold">Sin conexión: última previsión guardada.</p>
      }
    } @else if (!plot()) {
      <p class="text-ink-2 text-sm">La previsión aparece al dibujar una parcela en el mapa.</p>
    } @else if (resource.status() === 'error') {
      <div class="flex min-h-15 items-center gap-3">
        <p class="text-ink-2 text-sm">El servicio del tiempo no responde.</p>
        <button class="btn btn-quiet" (click)="resource.reload()">Reintentar</button>
      </div>
    } @else {
      <p class="text-ink-2 flex min-h-15 items-center text-sm" role="status">Cargando el tiempo…</p>
    }
  `,
})
export class WeatherWidget {
  readonly site = input.required<Site>();
  protected readonly labels = SKY_LABELS;
  protected readonly round = whole;
  protected readonly plot = computed(() => placeOf(this.site())?.id);
  protected readonly resource = httpResource<Weather>(() => {
    const id = this.plot();
    return id ? `/api/v1/weather/${id}` : undefined;
  });
  protected readonly weather = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly days = computed(() =>
    (this.weather()?.days ?? []).slice(0, DAYS).map((d, i) => {
      const name = i ? weekdayName(d.date) : 'Hoy';
      const alerts = alertsOf(d);
      const notes = alerts.map((a) => `. ${a.text}`).join('');
      const rain = d.rainMm ? `, ${num(d.rainMm)} mm de lluvia` : '';
      return {
        ...d,
        name,
        alerts,
        label: `${name}: ${SKY_LABELS[d.sky].toLowerCase()}, entre ${this.round(d.min)} y ${this.round(d.max)} grados${rain}${notes}`,
      };
    }),
  );
}

/** Open-Meteo pide que se le cite donde se usen sus datos. */
@Component({
  selector: 'mw-weather-source',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-ink-2 block text-xs' },
  template: `Datos del tiempo de
    <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>`,
})
export class WeatherSource {}
