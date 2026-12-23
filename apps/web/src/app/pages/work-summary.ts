import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Tabs, WORK_TABS } from '../ui/tabs';
import { FiguresPanel } from '../widgets/figures';
import { PlacePicker } from '../widgets/place';

/** Horas y riego de toda la empresa, de una finca o de una parcela. */
@Component({
  selector: 'mw-work-summary',
  imports: [FiguresPanel, PlacePicker, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="title mb-3 flex min-h-11 items-center text-2xl">Labores</h1>
    <mw-tabs label="Labores" [tabs]="tabs" />
    <mw-figures show="work" [place]="place()" [from]="from() ?? ''" [to]="to() ?? ''">
      <mw-place [farmId]="farmId() ?? ''" [plotId]="plotId() ?? ''" (changed)="filter($event)" />
    </mw-figures>
  `,
})
export class WorkSummaryPage {
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  private readonly router = inject(Router);
  protected readonly tabs = WORK_TABS;
  protected readonly place = computed(() => {
    const [farmId, plotId] = [this.farmId(), this.plotId()];
    return { ...(farmId && { farmId }), ...(plotId && { plotId }) };
  });

  protected filter({ farmId, plotId }: { farmId: string; plotId: string }) {
    const queryParams = { farmId: farmId || null, plotId: plotId || null };
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }
}
