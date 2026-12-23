import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { SALES_TABS, Tabs } from '../ui/tabs';
import { FiguresPanel } from '../widgets/figures';
import { SalesEditors } from './sales-editors';

/** Lo vendido por meses y por finca, y lo que falta por cobrar. */
@Component({
  selector: 'mw-sales-summary',
  imports: [FiguresPanel, Icon, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Ventas</h1>
      @if (session.can('sales.manage')) {
        <button class="btn btn-primary" (click)="editors.order()"><mw-icon name="plus" />Nuevo pedido</button>
      }
    </header>
    <mw-tabs label="Ventas" [tabs]="tabs" />
    <mw-figures show="sales" [from]="from() ?? ''" [to]="to() ?? ''" />
  `,
})
export class SalesSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(SalesEditors);
  protected readonly tabs = SALES_TABS;
}
