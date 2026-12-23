import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Dos fechas para filtrar una lista. */
@Component({
  selector: 'mw-date-range',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid grid-cols-2 gap-3 max-sm:w-full' },
  template: `
    <label
      ><span class="mb-1 block text-sm font-semibold">Desde</span>
      <input class="field" type="date" [value]="from()" (change)="pick('from', $event)" />
    </label>
    <label
      ><span class="mb-1 block text-sm font-semibold">Hasta</span>
      <input class="field" type="date" [value]="to()" (change)="pick('to', $event)" />
    </label>
  `,
})
export class DateRange {
  readonly from = input('');
  readonly to = input('');
  readonly changed = output<Record<string, string>>();
  protected pick(key: 'from' | 'to', event: Event) {
    this.changed.emit({ [key]: (event.target as HTMLInputElement).value });
  }
}
