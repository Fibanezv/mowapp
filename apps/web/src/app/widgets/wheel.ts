import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { CropFamily } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, MONTHS, num, shortDate, todayIso } from '../core/format';
import { ringSegment, wheel, yearWeek } from '../core/series';
import { CROP_LABELS, CropSwatch } from '../ui/crop';
import { State } from '../ui/state';
import { Tile, type TableData } from '../ui/tile';
import { Tip } from '../ui/tip';

const INNER = 36;
const OUTER = 100;

/** El año agrícola en círculo: un anillo por cultivo, una marca por semana. */
@Component({
  selector: 'mw-wheel',
  imports: [Tile, Tip, CropSwatch, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    path.week {
      transition: opacity 0.2s;
    }
    .faded {
      opacity: 0.12 !important;
    }
    .needle {
      stroke: var(--ink);
      stroke-width: 1.6;
    }
    .turn {
      animation: turn 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
      transform-origin: 0 0;
    }
    @keyframes turn {
      from {
        transform: rotate(-50deg);
        opacity: 0;
      }
    }
  `,
  template: `
    <mw-tile title="Rueda del año" note="Horas de trabajo por cultivo, últimos 12 meses" [table]="table()">
      @if (rings().length) {
        <div class="flex min-h-0 flex-1 flex-col items-center gap-3">
          <svg
            class="min-h-0 w-full flex-1"
            viewBox="-125 -120 250 240"
            role="img"
            [attr.aria-label]="summary()"
          >
            <g class="turn">
              @for (r of rings(); track r.family) {
                <circle [attr.r]="r.mid" fill="none" stroke="var(--sunken)" [attr.stroke-width]="r.thick" />
                @for (w of r.segments; track w.week) {
                  <path
                    class="week"
                    [attr.d]="w.d"
                    [style.fill]="'var(--c-' + r.family + ')'"
                    [style.opacity]="w.opacity"
                    [class.faded]="focus() && focus() !== r.family"
                    [mwTip]="w.tip"
                  />
                }
              }
            </g>
            @for (m of months; track m.label) {
              <text
                [attr.x]="m.x"
                [attr.y]="m.y"
                text-anchor="middle"
                dominant-baseline="central"
                font-size="10"
                font-weight="600"
                fill="var(--ink-2)"
              >
                {{ m.label }}
              </text>
            }
            <line class="needle" y1="-32" y2="-103" [attr.transform]="'rotate(' + needle + ')'" />
            <text class="figure" text-anchor="middle" y="4" font-size="25" fill="var(--ink)">
              {{ hours() }}
            </text>
            <text text-anchor="middle" y="17" font-size="10" fill="var(--ink-2)">horas</text>
          </svg>
          <ul class="flex flex-wrap justify-center gap-x-1">
            @for (r of rings(); track r.family) {
              <li>
                <button
                  class="flex min-h-9 items-center gap-1.5 px-1.5 text-sm font-semibold"
                  [attr.aria-pressed]="focus() === r.family"
                  [class.underline]="focus() === r.family"
                  (click)="focus.set(focus() === r.family ? null : r.family)"
                >
                  <mw-crop-swatch class="size-4" [family]="r.family" />{{ labels[r.family] }}
                </button>
              </li>
            }
          </ul>
        </div>
      } @else {
        <mw-state title="Sin horas registradas" text="Aquí verás en qué semanas se trabaja cada cultivo." />
      }
    </mw-tile>
  `,
})
export class WheelWidget {
  private readonly farm = inject(Farm);
  protected readonly labels = CROP_LABELS;
  protected readonly focus = signal<CropFamily | null>(null);
  protected readonly needle = ((yearWeek(todayIso()) + 0.5) / 52) * 360;
  protected readonly months = MONTHS.map((label, i) => {
    const a = ((i + 0.5) / 12) * 2 * Math.PI - Math.PI / 2;
    return { label, x: 113 * Math.cos(a), y: 113 * Math.sin(a) };
  });
  private readonly data = computed(() => wheel(this.farm.activities()));
  protected readonly rings = computed(() => {
    const data = this.data();
    const step = Math.min(18, (OUTER - INNER) / data.length);
    return data.map((r, i) => {
      const outer = OUTER - i * step;
      const thick = step - 2;
      return {
        ...r,
        thick,
        mid: outer - thick / 2,
        segments: r.weeks.map((w) => ({
          week: w.week,
          d: ringSegment(outer - thick, outer, (w.week + 0.06) / 52, (w.week + 0.94) / 52),
          opacity: [0, 0.34, 0.56, 0.78, 1][w.level],
          tip: `${CROP_LABELS[r.family]}\nSemana del ${this.weekStart(w.week)}: ${duration(w.minutes)}`,
        })),
      };
    });
  });
  private readonly minutes = computed(() => this.data().reduce((s, r) => s + r.total, 0));
  protected readonly hours = computed(() => num(Math.round(this.minutes() / 60)));
  protected readonly summary = computed(
    () =>
      `${this.hours()} horas en el año. ` +
      this.data()
        .map((r) => `${CROP_LABELS[r.family]}: ${duration(r.total)}`)
        .join('; '),
  );
  protected readonly table = computed<TableData>(() => ({
    head: ['Cultivo', 'Semana del', 'Tiempo'],
    rows: this.data().flatMap((r) =>
      r.weeks.map((w) => [CROP_LABELS[r.family], this.weekStart(w.week), duration(w.minutes)]),
    ),
  }));

  private weekStart(week: number) {
    return shortDate(new Date(Date.UTC(new Date().getFullYear(), 0, 1 + week * 7)).toISOString());
  }
}
