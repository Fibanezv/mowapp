import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CustomerView, Figures } from '@mowapp/shared';
import { TONE } from '../core/tones';
import { eur } from '../core/format';
import { Amounts } from '../ui/amounts';
import { Tile } from '../ui/tile';

/** Lo que falta por cobrar de todos los pedidos: lo vencido, lo que está en plazo y de quién es. */
@Component({
  selector: 'mw-owed',
  imports: [Amounts, RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `<mw-tile title="Pendiente de cobro" note="De todos los pedidos">
    <p class="figure mb-3 text-3xl">{{ eur(owed().pendingCents) }}</p>
    <ul>
      @for (o of rows(); track o.label) {
        <li class="border-line border-t">
          <a
            class="flex min-h-11 items-center justify-between gap-3 underline-offset-4 hover:underline"
            routerLink="/ventas/pedidos"
            [queryParams]="{ payment: o.payment }"
            ><span>{{ o.label }}</span
            ><span class="font-medium tabular-nums" [class.text-danger]="o.warn">{{ eur(o.cents) }}</span></a
          >
        </li>
      }
    </ul>
    @if (people().length) {
      <mw-amounts [color]="tone.material" class="border-line mt-1 border-t pt-4" [items]="people()" />
    }
  </mw-tile>`,
})
export class Owed {
  readonly owed = input.required<NonNullable<Figures['owed']>>();
  readonly customers = input<CustomerView[]>([]);
  protected readonly eur = eur;
  protected readonly tone = TONE;
  protected readonly rows = computed(() => {
    const { pendingCents, overdueCents } = this.owed();
    return [
      { label: 'Vencido', cents: overdueCents, payment: 'overdue', warn: overdueCents > 0 },
      { label: 'Todavía en plazo', cents: pendingCents - overdueCents, payment: 'pending', warn: false },
    ];
  });
  protected readonly people = computed(() =>
    this.customers()
      .map((c) => ({ name: c.name, value: c.soldCents - c.paidCents }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((c) => ({ ...c, text: eur(c.value) })),
  );
}
