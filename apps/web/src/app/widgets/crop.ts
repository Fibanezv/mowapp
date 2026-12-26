import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { Crops } from '../core/crops';

/** Elige un cultivo. */
@Component({
  selector: 'mw-crop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <label [class]="bare() ? 'min-w-0 max-sm:flex-auto sm:w-48' : 'basis-48 max-sm:flex-1'"
      ><span [class]="bare() ? 'sr-only' : 'mb-1 block text-sm font-semibold'">Cultivo</span>
      <select class="field" (change)="changed.emit(value($event))">
        <option value="">{{ bare() ? 'Todos los cultivos' : 'Todos' }}</option>
        @if (old()) {
          <option selected [value]="cropId()">Cultivo archivado</option>
        }
        @for (c of crops.list(); track c.id) {
          <option [value]="c.id" [selected]="c.id === cropId()">{{ c.name }}</option>
        }
      </select>
    </label>
  `,
})
export class CropPicker {
  protected readonly crops = inject(Crops);
  readonly cropId = input('');
  /** Sin el nombre a la vista, cuando ya se entiende por las opciones. */
  readonly bare = input(false, { transform: booleanAttribute });
  readonly changed = output<string>();
  /** El elegido ya no está entre los que se usan. */
  protected readonly old = computed(
    () =>
      !!this.cropId() &&
      this.crops.resource.hasValue() &&
      !this.crops.list().some((c) => c.id === this.cropId()),
  );
  protected value(event: Event) {
    return (event.target as HTMLSelectElement).value;
  }
}
