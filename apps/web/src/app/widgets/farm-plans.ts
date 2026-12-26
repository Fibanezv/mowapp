import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Farm } from '../core/farm';
import { Icon } from '../ui/icon';
import { FarmPlan } from './farm-plan';

/** El plano de la finca o, con varias, uno por finca. */
@Component({
  selector: 'mw-farm-plans',
  imports: [FarmPlan, Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-4', '[class.md:grid-cols-2]': 'cards().length > 1' },
  template: `
    @if (cards().length > 1) {
      @for (c of cards(); track c.site.id) {
        <section
          class="panel flex min-w-0 flex-col"
          [class.md:last:odd:col-span-2]="cards().length > 1"
          [attr.aria-label]="'Finca ' + c.site.name"
        >
          <header class="flex items-start justify-between gap-x-3 px-4 pt-2 pb-2.5 leading-snug">
            <div class="min-w-0">
              <h2 class="title">
                <a
                  class="-mb-1 flex min-h-9 items-center gap-1 underline-offset-4 hover:underline"
                  [routerLink]="['/campo/fincas', c.site.id]"
                  >{{ c.site.name }}<mw-icon name="right" [size]="16"
                /></a>
              </h2>
              <p class="text-ink-2 text-sm">{{ c.detail }}</p>
            </div>
            @if (c.late) {
              <p class="text-danger pt-2 text-sm font-medium">
                {{ c.late === 1 ? '1 tarea atrasada' : c.late + ' tareas atrasadas' }}
              </p>
            }
          </header>
          <mw-farm-plan class="min-h-56 flex-1 lg:min-h-72" [margin]="4" [site]="c.site" />
        </section>
      }
    } @else {
      <section class="panel grid" aria-label="Plano de la finca">
        <mw-farm-plan class="min-h-72 lg:min-h-96" [margin]="4" [site]="cards()[0]?.site" />
      </section>
    }
  `,
})
export class FarmPlans {
  protected readonly farm = inject(Farm);
  protected readonly cards = computed(() =>
    this.farm.sites().map((site) => ({ site, detail: this.farm.size(site), late: this.farm.late(site) })),
  );
}
