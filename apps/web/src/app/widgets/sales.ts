import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { eur, todayIso } from '../core/format';
import { salesMonths } from '../core/series';
import { Tile, type TableData } from '../ui/tile';
import { Tip } from '../ui/tip';

@Component({
  selector: 'mw-sales',
  imports: [Tile, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  styles: `
    .paid {
      background: var(--c-lavanda);
    }
    .pending {
      background: repeating-linear-gradient(135deg, var(--c-lavanda) 0 2px, transparent 2px 6px);
      box-shadow: inset 0 0 0 1.5px var(--c-lavanda);
    }
    .bar {
      transform-origin: bottom;
      animation: grow 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
    }
    @keyframes grow {
      from {
        transform: scaleY(0);
      }
    }
  `,
  template: `
    <mw-tile
      title="Ventas"
      [note]="farm.plotId() ? 'Toda la finca: las ventas no se reparten por parcela' : 'Últimos 12 meses'"
      [table]="table()"
    >
      <div class="flex flex-wrap items-end gap-x-6 gap-y-1">
        <p class="figure text-4xl">{{ eur(total().paid + total().pending) }}</p>
        <p class="flex items-center gap-2 text-sm font-semibold">
          <span class="paid size-3.5 rounded-[2px]"></span>Cobrado {{ eur(total().paid) }}
        </p>
        <p class="flex items-center gap-2 text-sm font-semibold">
          <span class="pending size-3.5 rounded-[2px]"></span>Pendiente {{ eur(total().pending) }}
        </p>
      </div>
      <ol class="mt-4 flex min-h-24 flex-1 gap-1" aria-label="Ventas por mes">
        @for (m of months(); track m.key; let i = $index) {
          <li class="flex flex-1 flex-col" [mwTip]="m.tip">
            <span class="sr-only">{{ m.tip }}</span>
            <div
              class="flex min-h-0 flex-1 flex-col items-center justify-end gap-0.5 border-b-2"
              style="border-color: var(--ink-2)"
            >
              <div
                class="bar flex h-full w-full max-w-7 flex-col justify-end gap-0.5"
                [style.animation-delay.ms]="i * 30"
              >
                @if (m.pendingH) {
                  <div class="pending rounded-t-[4px]" [style.height.%]="m.pendingH"></div>
                }
                @if (m.paidH) {
                  <div class="paid" [class.rounded-t-[4px]]="!m.pendingH" [style.height.%]="m.paidH"></div>
                }
              </div>
            </div>
            <span class="text-ink-2 narrow pt-1 text-center text-xs" aria-hidden="true">{{ m.label }}</span>
          </li>
        }
      </ol>
    </mw-tile>
  `,
})
export class SalesWidget {
  protected readonly farm = inject(Farm);
  protected readonly eur = eur;
  private readonly raw = computed(() => salesMonths(this.farm.data()?.orders ?? [], todayIso()));
  protected readonly months = computed(() => {
    const max = Math.max(1, ...this.raw().map((m) => m.paid + m.pending));
    return this.raw().map((m) => ({
      ...m,
      paidH: (m.paid / max) * 97,
      pendingH: (m.pending / max) * 97,
      tip: `${m.label} ${m.key.slice(0, 4)}: ${eur(m.paid + m.pending)}\nCobrado ${eur(m.paid)}\nPendiente ${eur(m.pending)}`,
    }));
  });
  protected readonly total = computed(() =>
    this.raw().reduce((s, m) => ({ paid: s.paid + m.paid, pending: s.pending + m.pending }), {
      paid: 0,
      pending: 0,
    }),
  );
  protected readonly table = computed<TableData>(() => ({
    head: ['Mes', 'Cobrado', 'Pendiente'],
    rows: this.raw().map((m) => [`${m.label} ${m.key.slice(0, 4)}`, eur(m.paid), eur(m.pending)]),
  }));
}
