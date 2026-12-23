import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Farm } from '../core/farm';

/** Elige finca y, dentro de ella, parcela. La finca solo se pregunta si hay más de una. */
@Component({
  selector: 'mw-place',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (farm.many()) {
      <label class="basis-48 max-sm:flex-1"
        ><span class="mb-1 block text-sm font-semibold">Finca</span>
        <select class="field" (change)="chooseFarm(value($event))">
          <option value="">Todas</option>
          @for (s of farm.sites(); track s.id) {
            <option [value]="s.id" [selected]="s.id === farmId()">{{ s.name }}</option>
          }
        </select>
      </label>
    }
    @if (plots()) {
      <label class="basis-48 max-sm:flex-1"
        ><span class="mb-1 block text-sm font-semibold">Parcela</span>
        <select class="field" (change)="changed.emit({ farmId: farmId(), plotId: value($event) })">
          <option value="">Todas</option>
          @if (loose() && !farmId()) {
            <option value="none" [selected]="plotId() === 'none'">{{ loose() }}</option>
          }
          @for (s of groups(); track s.id) {
            @if (groups().length > 1) {
              <optgroup [label]="s.name">
                @for (p of s.plots; track p.id) {
                  <option [value]="p.id" [selected]="p.id === plotId()">{{ p.name }}</option>
                }
              </optgroup>
            } @else {
              @for (p of s.plots; track p.id) {
                <option [value]="p.id" [selected]="p.id === plotId()">{{ p.name }}</option>
              }
            }
          }
        </select>
      </label>
    }
  `,
})
export class PlacePicker {
  protected readonly farm = inject(Farm);
  readonly farmId = input('');
  readonly plotId = input('');
  /** Pregunta también la parcela. */
  readonly plots = input(true);
  /** Nombre de lo que no es de ninguna parcela, si se puede elegir. */
  readonly loose = input('');
  readonly changed = output<{ farmId: string; plotId: string }>();
  protected readonly groups = computed(() =>
    this.farm.sites().filter((s) => s.plots.length && (!this.farmId() || s.id === this.farmId())),
  );

  protected chooseFarm(farmId: string) {
    const site = this.farm.sites().find((s) => s.id === farmId);
    const stays = !farmId || site?.plots.some((p) => p.id === this.plotId());
    this.changed.emit({ farmId, plotId: stays ? this.plotId() : '' });
  }
  protected value(event: Event) {
    return (event.target as HTMLSelectElement).value;
  }
}
