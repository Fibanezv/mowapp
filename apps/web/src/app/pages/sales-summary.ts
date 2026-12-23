import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SALES_TABS, Tabs } from '../ui/tabs';
import { FiguresPanel } from '../widgets/figures';

/** Lo vendido por meses y por finca, y lo que falta por cobrar. */
@Component({
  selector: 'mw-sales-summary',
  imports: [FiguresPanel, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="title mb-3 flex min-h-11 items-center text-2xl">Ventas</h1>
    <mw-tabs label="Ventas" [tabs]="tabs" />
    <mw-figures show="sales" [from]="from() ?? ''" [to]="to() ?? ''" />
  `,
})
export class SalesSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly tabs = SALES_TABS;
}
