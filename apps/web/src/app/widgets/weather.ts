import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Weather } from '@mowapp/shared';
import { num, weekdayName } from '../core/format';
import type { Site } from '../core/sites';
import { Icon, type IconName } from '../ui/icon';
import { SKY_LABELS, SkyIcon } from '../ui/sky-icon';

/** Racha del día, en km/h, a partir de la que conviene no tratar ni trabajar en altura. */
const STRONG_WIND = 50;
const DAYS = 4;

/** El tiempo de una finca, en la primera de sus parcelas que esté dibujada. En su tarjeta, los días van debajo. */
@Component({
  selector: 'mw-weather',
  imports: [Icon, SkyIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'rounded-plot flex flex-col justify-center px-3 py-2' },
  template: `
    <h3 class="sr-only">Tiempo</h3>
    @if (weather(); as w) {
      <div
        class="flex items-center justify-between gap-4 @2xl/farm:flex-col @2xl/farm:items-stretch @2xl/farm:gap-1.5"
      >
        <div class="flex shrink-0 items-center gap-2.5">
          <mw-sky [sky]="w.sky" [night]="!w.isDay" [size]="44" />
          <div>
            <p class="figure text-2xl whitespace-nowrap">
              <span class="sr-only">{{ labels[w.sky] }}, </span>{{ round(w.temperature) }} °C
            </p>
            <p class="text-ink-2 mt-0.5 text-xs whitespace-nowrap">Viento {{ round(w.windKmh) }} km/h</p>
          </div>
        </div>
        <!-- Los días que no caben en una fila quedan ocultos a la vista. -->
        <ol
          class="flex h-16.5 min-w-0 flex-1 flex-wrap justify-end gap-x-3 gap-y-4 overflow-hidden @2xl/farm:flex-none @2xl/farm:justify-between @2xl/farm:gap-x-1"
        >
          @for (d of days(); track d.date) {
            <li class="text-center">
              <span class="sr-only">{{ d.label }}</span>
              <span class="flex flex-col items-center" aria-hidden="true" [title]="d.label">
                <span class="text-ink-2 text-xs first-letter:uppercase">{{ d.name }}</span>
                <mw-sky class="my-0.5" [sky]="d.sky" [size]="26" />
                <span class="flex gap-1 text-xs tabular-nums"
                  ><b class="font-semibold">{{ round(d.max) }}°</b>
                  <span [class]="d.min <= 0 ? 'text-warning font-semibold' : 'text-ink-2'"
                    >{{ round(d.min) }}°</span
                  ></span
                >
              </span>
            </li>
          }
        </ol>
      </div>
      @for (a of alerts(); track a.text) {
        <p class="text-warning mt-1.5 flex items-center gap-1.5 text-xs font-semibold">
          <mw-icon [name]="a.icon" [size]="14" />{{ a.text }}
        </p>
      }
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
  /** Evita mostrar «-0». */
  protected readonly round = (n: number) => Math.round(n) + 0;
  protected readonly plot = computed(() => this.site().plots.find((p) => p.center)?.id);
  protected readonly resource = httpResource<Weather>(() => {
    const id = this.plot();
    return id ? `/api/v1/weather/${id}` : undefined;
  });
  protected readonly weather = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly days = computed(() =>
    (this.weather()?.days ?? []).slice(0, DAYS).map((d, i) => {
      const name = i ? weekdayName(d.date) : 'Hoy';
      const rain = d.rainMm ? `, ${num(d.rainMm)} mm de lluvia` : '';
      return {
        ...d,
        name,
        label: `${name}: ${SKY_LABELS[d.sky].toLowerCase()}, entre ${this.round(d.min)} y ${this.round(d.max)} grados${rain}`,
      };
    }),
  );
  /** Lo que obliga a cambiar planes. */
  protected readonly alerts = computed(() => {
    const names = (days: { name: string }[]) => days.map((d) => d.name.toLowerCase()).join(', ');
    const frost = this.days().filter((d) => d.min <= 0);
    const wind = this.days().filter((d) => d.windMax >= STRONG_WIND);
    const list: { icon: IconName; text: string }[] = [];
    if (frost.length) list.push({ icon: 'frost', text: `Helada: ${names(frost)}` });
    if (wind.length) list.push({ icon: 'wind', text: `Viento fuerte: ${names(wind)}` });
    return list;
  });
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
