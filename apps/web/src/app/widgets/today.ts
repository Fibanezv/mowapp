import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { dayDiff, dueLabel } from '../core/format';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Tile } from '../ui/tile';

@Component({
  selector: 'mw-today',
  imports: [Tile, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    .box {
      box-shadow: inset 0 0 0 2.5px currentColor;
      transition: background-color 0.18s;
    }
    .tick {
      fill: none;
      stroke: var(--sun-tile);
      stroke-width: 3.5;
      stroke-dasharray: 26;
      stroke-dashoffset: 26;
      transition: stroke-dashoffset 0.28s 0.06s ease-out;
    }
    [aria-checked='true'] .box {
      background: currentColor;
    }
    [aria-checked='true'] .tick {
      stroke-dashoffset: 0;
    }
    .label {
      background: linear-gradient(currentColor, currentColor) 0 55% / 0 2px no-repeat;
      transition: background-size 0.3s ease-out;
    }
    [aria-checked='true'] .label {
      background-size: 100% 2px;
    }
  `,
  template: `
    <mw-tile title="Hoy en el campo" tone="sun">
      <p class="figure text-6xl">{{ pending() }}</p>
      <p class="mb-2 font-semibold">
        {{ pending() === 1 ? 'tarea para hoy o atrasada' : 'tareas para hoy o atrasadas' }}
      </p>
      @if (rows().length) {
        <ul class="-mx-2 min-h-0 flex-1 overflow-auto">
          @for (t of rows(); track t.id) {
            <li class="border-t border-current/20">
              <button
                role="checkbox"
                class="flex min-h-13 w-full items-center gap-3 px-2 py-1.5 text-left"
                [attr.aria-checked]="t.status === 'done'"
                (click)="farm.setTask(t, t.status === 'done' ? 'pending' : 'done')"
              >
                <span class="box rounded-plot grid size-7 shrink-0 place-items-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path class="tick" d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
                <span class="min-w-0 flex-1 leading-snug">
                  <span class="label font-semibold">{{ t.title }}</span>
                  <span class="flex flex-wrap items-center gap-x-2 text-sm">
                    <b class="flex items-center gap-1">
                      @if (t.late) {
                        <mw-icon name="alert" [size]="15" /><span class="sr-only">Atrasada:</span>
                      }
                      {{ t.due }}
                    </b>
                    <span>{{ t.place }}</span>
                  </span>
                </span>
              </button>
            </li>
          }
        </ul>
      } @else {
        <mw-state title="Nada pendiente aquí" text="Esta parcela no tiene tareas abiertas." />
      }
    </mw-tile>
  `,
})
export class TodayWidget {
  protected readonly farm = inject(Farm);
  protected readonly rows = computed(() =>
    [...this.farm.tasks()]
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
      .map((t) => ({
        ...t,
        due: dueLabel(t.dueAt),
        late: t.status !== 'done' && !!t.dueAt && dayDiff(t.dueAt) < 0,
        place: this.farm.plots().find((p) => p.id === t.plotId)?.name ?? 'Toda la finca',
      })),
  );
  protected readonly pending = computed(
    () => this.farm.tasks().filter((t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) <= 0).length,
  );
}
