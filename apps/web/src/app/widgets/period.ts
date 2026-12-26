import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Router } from '@angular/router';
import type { CampaignView } from '@mowapp/shared';
import { todayIso } from '../core/format';
import { live } from '../core/records';
import { readPeriod } from '../core/series';
import { DateRange } from '../ui/date-range';

const OTHER = 'otras';

/** Elige unas fechas, hasta dos años. Se guardan en la dirección; vacías son los últimos doce meses. */
@Component({
  selector: 'mw-period',
  imports: [DateRange],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-end gap-3 max-sm:w-full' },
  template: `
    <label class="max-sm:w-full max-sm:basis-full" [class]="bare() ? 'sm:w-48' : 'basis-56'"
      ><span [class]="bare() ? 'sr-only' : 'mb-1 block text-sm font-semibold'">{{ label() }}</span>
      <select class="field" (change)="choose($event)">
        @for (o of options(); track o.id) {
          <option [value]="o.id" [selected]="o.id === chosen()">{{ o.label }}</option>
        }
      </select>
    </label>
    @if (chosen() === other) {
      <mw-date-range [from]="from()" [to]="to()" (changed)="type($event)" />
      @if (problem()) {
        <p class="text-danger basis-full text-sm font-medium" role="alert">{{ problem() }}</p>
      }
    }
    @if (failed()) {
      <p class="text-danger flex basis-full flex-wrap items-center gap-3 font-medium" role="alert">
        No se han podido cargar estas fechas.
        <button class="btn btn-quiet" (click)="retry.emit()">Reintentar</button>
      </p>
    }
  `,
})
export class PeriodPicker {
  readonly label = input.required<string>();
  /** Sin el nombre a la vista, cuando ya se entiende por el sitio. */
  readonly bare = input(false, { transform: booleanAttribute });
  readonly failed = input(false);
  readonly retry = output();
  readonly from = input('');
  readonly to = input('');
  private readonly router = inject(Router);
  protected readonly other = OTHER;
  private readonly campaigns = live<CampaignView[]>(() => '/api/v1/campaigns');

  protected readonly options = computed(() => {
    const today = todayIso();
    const campaigns = this.campaigns.hasValue() ? this.campaigns.value() : [];
    return [
      { id: '', label: 'Últimos 12 meses', from: '', to: '' },
      { id: 'year', label: 'Este año', from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
      // Sin las dos fechas no se sabe qué meses enseñar.
      ...campaigns.flatMap((c) =>
        readPeriod(c.startDate, c.endDate)
          ? [{ id: c.id, label: c.name, from: c.startDate!, to: c.endDate! }]
          : [],
      ),
      { id: OTHER, label: 'Otras fechas', from: '', to: '' },
    ];
  });
  /** Se deduce de las fechas, para que la dirección sirva también al compartirla. */
  protected readonly chosen = linkedSignal(() => {
    if (!this.from() && !this.to()) return '';
    return this.options().find((o) => o.from && o.from === this.from() && o.to === this.to())?.id ?? OTHER;
  });
  protected readonly problem = computed(() => {
    const [from, to] = [this.from(), this.to()];
    if (!from || !to || readPeriod(from, to)) return '';
    return to < from ? 'La segunda fecha es anterior a la primera' : 'Elige como mucho dos años';
  });

  protected choose(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    this.chosen.set(id);
    if (id === OTHER) return;
    const { from, to } = this.options().find((o) => o.id === id)!;
    this.go({ from, to });
  }
  protected type(change: Record<string, string>) {
    this.go(change);
  }
  private go(change: Record<string, string>) {
    const queryParams = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
