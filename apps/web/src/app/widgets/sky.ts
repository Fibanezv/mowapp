import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Farm } from '../core/farm';
import { num, weekdayName } from '../core/format';
import { sunProgress } from '../core/series';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tip } from '../ui/tip';

const clock = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
});

/** El cielo de ahora mismo sobre la finca y los próximos siete días. */
@Component({
  selector: 'mw-sky',
  imports: [Icon, State, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full flex-col', '[attr.data-phase]': 'phase()' },
  styles: `
    :host {
      background: var(--surface);
    }
    .scene {
      background: var(--sky);
      color: #fff;
      transition: background-color 1s;
    }
    :host {
      --sky: #1c5fa8;
      --far: #2f7a5c;
      --near: #1d5a40;
    }
    :host([data-phase='low']) {
      --sky: #a34a2c;
      --far: #5f3a4a;
      --near: #3a2a3e;
    }
    :host([data-phase='grey']) {
      --sky: #4d6473;
      --far: #4b6358;
      --near: #33483e;
    }
    :host([data-phase='night']) {
      --sky: #131c3d;
      --far: #1a2c3e;
      --near: #0f1e2c;
    }
    .rain line {
      animation: fall 0.9s linear infinite;
    }
    @keyframes fall {
      from {
        transform: translate(6px, -30px);
      }
      to {
        transform: translate(-6px, 60px);
      }
    }
    .puff {
      animation: sway 16s ease-in-out infinite alternate;
    }
    @keyframes sway {
      to {
        transform: translateX(26px);
      }
    }
  `,
  template: `
    @if (farm.weather(); as w) {
      <div class="scene relative min-h-36 flex-1 overflow-hidden">
        <svg
          class="absolute inset-0 h-full w-full"
          viewBox="0 0 320 200"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          @if (sun(); as s) {
            <path
              d="M30 170A130 118 0 0 1 290 170"
              fill="none"
              stroke="#fff"
              stroke-opacity=".35"
              stroke-dasharray="2 6"
            />
            <circle [attr.cx]="s.x" [attr.cy]="s.y" r="26" fill="#ffd83d" fill-opacity=".25" />
            <circle [attr.cx]="s.x" [attr.cy]="s.y" r="16" fill="#ffd83d" />
          } @else {
            @for (s of stars; track $index) {
              <circle [attr.cx]="s[0]" [attr.cy]="s[1]" [attr.r]="s[2]" fill="#fff" fill-opacity=".8" />
            }
            <path d="M262 38a19 19 0 1 0 20 27 16 16 0 0 1-20-27z" fill="#f4efd2" />
          }
          @for (c of puffs(); track c[0]) {
            <path
              class="puff"
              fill="#fff"
              fill-opacity=".5"
              [attr.d]="
                'M' +
                c[0] +
                ' ' +
                c[1] +
                'h58a10 10 0 0 0 0-20 17 17 0 0 0-31-7 13 13 0 0 0-22 9 9 9 0 0 0-5 18z'
              "
            />
          }
          @if ((w.days[0]?.rainMm ?? 0) > 0.2) {
            <g class="rain" stroke="#fff" stroke-opacity=".5" stroke-width="1.4">
              @for (x of drops; track x) {
                <line
                  [attr.x1]="x"
                  [attr.x2]="x - 3"
                  y1="70"
                  y2="84"
                  [style.animation-delay.ms]="-((x * 37) % 900)"
                />
              }
            </g>
          }
          <path d="M0 168c60-26 110-22 160-8s100 10 160-12v52H0z" fill="var(--far)" />
          <path d="M0 184c70-14 130-10 190-2s90 2 130-8v26H0z" fill="var(--near)" />
        </svg>
        <div class="relative flex h-full flex-col p-4">
          <h2 class="wide text-[17px]">Cielo en {{ farm.plot()?.name ?? 'la finca' }}</h2>
          <p class="figure mt-2 text-6xl">{{ round(w.temperature) }}°</p>
          <p class="mt-auto flex items-center gap-2 text-sm font-semibold">
            <mw-icon name="wind" [size]="18" />{{ round(w.windKmh) }} km/h
            <span class="ml-auto tabular-nums">{{ w.sunrise.slice(11) }} a {{ w.sunset.slice(11) }}</span>
          </p>
        </div>
      </div>
      <ol class="grid grid-cols-7 px-2 pt-3" aria-label="Próximos siete días">
        @for (d of days(); track d.date) {
          <li class="flex flex-col items-center text-sm tabular-nums" [mwTip]="d.tip">
            <span class="sr-only">{{ d.tip }}</span>
            <span aria-hidden="true" class="font-semibold">{{ $first ? 'Hoy' : d.name }}</span>
            <span aria-hidden="true" class="relative my-1 h-20 w-full">
              <span class="absolute inset-x-0 text-center text-[13px]" [style.bottom.%]="d.top"
                >{{ round(d.max) }}°</span
              >
              <span
                class="absolute left-1/2 w-2 -translate-x-1/2 rounded-full"
                style="background: var(--c-cereal)"
                [style.bottom.%]="d.low"
                [style.height.%]="d.top - d.low"
              ></span>
              <span
                class="text-ink-2 absolute inset-x-0 translate-y-full text-center text-[13px]"
                [style.bottom.%]="d.low"
                >{{ round(d.min) }}°</span
              >
            </span>
            <span aria-hidden="true" class="flex h-7 w-4 items-end" style="background: var(--sunken)">
              <span class="w-full" style="background: var(--c-agua)" [style.height.%]="d.rain"></span>
            </span>
            <span aria-hidden="true" class="text-ink-2 text-xs">{{ d.rainMm ? num(d.rainMm) : '–' }}</span>
          </li>
        }
      </ol>
      <p class="text-ink-2 px-4 pt-1 pb-3 text-xs">
        Abajo, lluvia en mm.
        @if (w.stale) {
          <b>Sin conexión: última previsión guardada.</b>
        }
        Datos de
        <a class="underline" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>.
      </p>
    } @else if (farm.weatherFailed()) {
      <mw-state
        class="p-4"
        kind="error"
        title="Sin previsión"
        text="El servicio del tiempo no responde. El resto del panel funciona."
        action="Reintentar"
        (act)="farm.retryWeather()"
      />
    } @else {
      <mw-state class="p-4" kind="loading" />
    }
  `,
})
export class SkyWidget {
  protected readonly farm = inject(Farm);
  protected readonly num = num;
  protected readonly round = Math.round;
  private readonly now = signal(clock.format(new Date()));
  protected readonly drops = Array.from({ length: 26 }, (_, i) => 8 + i * 12);
  protected readonly stars = Array.from({ length: 34 }, (_, i) => [
    (i * 97) % 320,
    (i * 53) % 135,
    i % 5 ? 0.8 : 1.5,
  ]);

  private readonly progress = computed(() => {
    const w = this.farm.weather();
    return w ? sunProgress(this.now(), w.sunrise.slice(11), w.sunset.slice(11)) : null;
  });
  protected readonly sun = computed(() => {
    const p = this.progress();
    if (p === null) return null;
    const a = Math.PI * (1 - p);
    return { x: 160 + 130 * Math.cos(a), y: 170 - 118 * Math.sin(a) };
  });
  protected readonly phase = computed(() => {
    const p = this.progress();
    if (p === null) return 'night';
    if (p < 0.1 || p > 0.9) return 'low';
    return (this.farm.weather()?.cloudCover ?? 0) > 80 ? 'grey' : 'day';
  });
  protected readonly puffs = computed(() => {
    const cover = this.farm.weather()?.cloudCover ?? 0;
    return [
      [150, 70],
      [40, 108],
      [215, 118],
      [95, 52],
    ].slice(0, Math.ceil(cover / 25));
  });
  protected readonly days = computed(() => {
    const days = this.farm.weather()?.days ?? [];
    const lo = Math.min(...days.map((d) => d.min));
    const span = Math.max(...days.map((d) => d.max)) - lo || 1;
    const wettest = Math.max(5, ...days.map((d) => d.rainMm));
    const at = (t: number) => 24 + ((t - lo) / span) * 50;
    return days.map((d) => ({
      ...d,
      name: weekdayName(d.date),
      top: at(d.max),
      low: at(d.min),
      rain: (d.rainMm / wettest) * 100,
      tip: `${weekdayName(d.date)}: de ${Math.round(d.min)}° a ${Math.round(d.max)}°\nLluvia ${num(d.rainMm)} mm (${d.rainChance} %)\nViento ${Math.round(d.windMax)} km/h`,
    }));
  });

  constructor() {
    const timer = setInterval(() => this.now.set(clock.format(new Date())), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
