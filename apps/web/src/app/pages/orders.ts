import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { ORDER_STATUS_LABELS, ORDER_STATUSES } from '@mowapp/shared';
import { chosen, Filters } from '../ui/filters';
import { DateRange } from '../ui/date-range';
import { Icon } from '../ui/icon';
import { SALES_TABS, Tabs } from '../ui/tabs';
import { Session } from '../core/session';
import { OrderList } from './order-list';
import { SalesEditors } from './sales-editors';
import { PageTitle } from '../shell/page-title';

/** Los filtros viven en la dirección: se pueden compartir y el botón Atrás funciona. */
@Component({
  selector: 'mw-orders-page',
  imports: [Filters, DateRange, Icon, OrderList, PageTitle, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Ventas</h1>
      @if (session.can('sales.manage')) {
        <button class="btn btn-primary" (click)="editors.order()"><mw-icon name="plus" />Nuevo pedido</button>
      }
    </header>
    <mw-tabs label="Ventas" [tabs]="tabs" />
    <mw-filters class="mb-4" [count]="chosen(status(), payment(), from() || to())">
      <label search class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Número, cliente o producto"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      @for (s of selects(); track s.key) {
        <label class="basis-40 max-sm:flex-1"
          ><span class="mb-1 block text-sm font-semibold">{{ s.label }}</span>
          <select class="field" (change)="filter(s.change(value($event)))">
            @for (o of s.options; track o.id) {
              <option [value]="o.id" [selected]="o.id === s.value">{{ o.label }}</option>
            }
          </select>
        </label>
      }
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
      @if (active()) {
        <button class="btn btn-quiet" (click)="clear()">Quitar filtros</button>
      }
    </mw-filters>
    <mw-orders class="panel" [filters]="filters()" />
  `,
})
export class OrdersPage {
  protected readonly chosen = chosen;
  readonly q = input<string>();
  readonly status = input<string>();
  readonly payment = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(SalesEditors);
  private readonly router = inject(Router);
  protected readonly tabs = SALES_TABS;
  protected readonly selects = computed(() => [
    {
      key: 'status',
      change: (status: string) => ({ status }) as Record<string, string>,
      label: 'Estado',
      value: this.status() ?? '',
      options: [
        { id: '', label: 'Todos' },
        ...ORDER_STATUSES.map((id) => ({ id: id as string, label: ORDER_STATUS_LABELS[id] })),
      ],
    },
    {
      key: 'payment',
      change: (payment: string) => ({ payment }) as Record<string, string>,
      label: 'Cobro',
      value: this.payment() ?? '',
      options: [
        { id: '', label: 'Todos' },
        { id: 'pending', label: 'Por cobrar' },
        { id: 'overdue', label: 'Vencidos' },
      ],
    },
  ]);
  protected readonly filters = computed(() => {
    const all = {
      q: this.q(),
      status: this.status(),
      payment: this.payment(),
      from: this.from(),
      to: this.to(),
    };
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Record<string, string>;
  });
  protected readonly active = computed(() => Object.keys(this.filters()).length > 0);

  private timer?: ReturnType<typeof setTimeout>;
  protected search(event: Event) {
    const q = this.value(event).trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected value(event: Event) {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
  protected filter(change: Record<string, string>, replaceUrl = false) {
    const queryParams = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl });
  }
  protected clear() {
    void this.router.navigate([], { queryParams: {} });
  }
}
