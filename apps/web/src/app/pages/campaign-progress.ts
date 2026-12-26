import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { CampaignView } from '@mowapp/shared';
import { progressOf, stateOf } from '../core/campaigns';
import { todayIso } from '../core/format';

/** En qué punto está una campaña y cuánto lleva. */
@Component({
  selector: 'mw-campaign-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
      <span class="font-medium" [class.text-danger]="state().warn">{{ state().label }}</span>
      @if (days(); as d) {
        <span class="text-ink-2 tabular-nums">{{ d.text }}</span>
      }
    </p>
    @if (days(); as d) {
      <div class="bg-sunken mt-1.5 h-2.5 rounded-[3px]" aria-hidden="true">
        <div class="h-full rounded-[3px]" style="background: var(--harvest)" [style.width.%]="d.share"></div>
      </div>
    }
  `,
})
export class CampaignProgress {
  readonly campaign = input.required<CampaignView>();
  protected readonly state = computed(() => stateOf(this.campaign(), todayIso()));
  protected readonly days = computed(() => {
    const p = progressOf(this.campaign(), todayIso());
    if (!p) return null;
    const text = p.day && p.day < p.total ? `Día ${p.day} de ${p.total}` : `${p.total} días`;
    return { text, share: (p.day / p.total) * 100 };
  });
}
