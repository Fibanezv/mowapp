import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { Session } from '../core/session';
import { Editors } from '../pages/editors';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';

/** Sin parcelas. Si tampoco hay fincas, se empieza por ahí. */
@Component({
  selector: 'mw-no-plots',
  imports: [Icon, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<mw-state
    title="Todavía no hay parcelas"
    [text]="
      first()
        ? 'Crea antes la finca y después dibuja en ella sus parcelas.'
        : 'Añade la primera y dibuja su contorno sobre la foto aérea.'
    "
  >
    @if (first()) {
      <button class="btn btn-primary mt-2" (click)="editors.farmForm()">
        <mw-icon name="plus" />Nueva finca
      </button>
    }
    <mw-scene name="plots" />
  </mw-state>`,
})
export class NoPlots {
  private readonly farm = inject(Farm);
  private readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly first = computed(
    () => !this.farm.data()?.farms.length && this.session.can('field.edit'),
  );
}
