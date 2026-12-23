import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Farm } from '../core/farm';
import { dayDiff } from '../core/format';
import { Icon } from '../ui/icon';
import { FarmPlan } from './farm-plan';

/** El plano de la finca que se está viendo o, con varias, uno por finca. */
@Component({
  selector: 'mw-farm-plans',
  imports: [FarmPlan, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-4', '[class.sm:grid-cols-2]': 'cards().length > 2' },
  template: `
    @if (cards().length > 1) {
      @for (c of cards(); track c.site.id) {
        <section
          class="panel flex min-w-0 flex-col"
          [class]="cards().length > 2 ? 'sm:last:odd:col-span-2' : 'sm:flex-row'"
          [attr.aria-label]="'Finca ' + c.site.name"
        >
          <header
            class="flex items-start justify-between gap-x-3 px-4 pt-2 pb-2.5 leading-snug"
            [class]="cards().length > 2 ? '' : 'sm:w-44 sm:shrink-0 sm:flex-col sm:justify-start sm:pt-3'"
          >
            <div class="min-w-0">
              <h2 class="title">
                <button
                  class="-mb-1 flex min-h-9 items-center gap-1 text-left underline-offset-4 hover:underline"
                  (click)="farm.chooseFarm(c.site.id)"
                >
                  {{ c.site.name }}<mw-icon name="right" [size]="16" />
                </button>
              </h2>
              <p class="text-ink-2 text-sm">{{ c.detail }}</p>
            </div>
            @if (c.late) {
              <p class="text-danger pt-2 text-sm font-medium">
                {{ c.late === 1 ? '1 tarea atrasada' : c.late + ' tareas atrasadas' }}
              </p>
            }
          </header>
          <mw-farm-plan class="min-h-56 flex-1" [site]="c.site" />
        </section>
      }
    } @else {
      <section class="panel grid" aria-label="Plano de la finca">
        <mw-farm-plan [site]="cards()[0]?.site" />
      </section>
    }
  `,
})
export class FarmPlans {
  protected readonly farm = inject(Farm);
  protected readonly cards = computed(() => {
    const late = (this.farm.data()?.tasks ?? []).filter(
      (t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0 && t.plotId,
    );
    return this.farm.visible().map((site) => {
      const area = site.plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0);
      return {
        site,
        detail: [
          site.plots.length === 1 ? '1 parcela' : `${site.plots.length || 'Sin'} parcelas`,
          area && this.farm.area(area),
        ]
          .filter(Boolean)
          .join(', '),
        late: late.filter((t) => (t.farmId ?? 'none') === site.id).length,
      };
    });
  });
}
