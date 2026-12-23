import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { PURCHASE_STATUS_LABELS, PURCHASE_STATUSES } from '@mowapp/shared';
import { DateRange } from '../ui/date-range';
import { Icon } from '../ui/icon';
import { COSTS_TABS, Tabs } from '../ui/tabs';
import { CostsEditors } from './costs-editors';
import { PurchaseList } from './purchase-list';

/** Los filtros viven en la dirección, como en los pedidos. */
@Component({
  selector: 'mw-purchases-page',
  imports: [DateRange, Icon, PurchaseList, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Compras</h1>
      <button class="btn btn-primary" (click)="editors.purchase()">
        <mw-icon name="plus" />Nueva compra
      </button>
    </header>
    <mw-tabs label="Costes" [tabs]="tabs" />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Proveedor, factura o producto"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <label class="basis-40 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Estado</span>
        <select class="field" (change)="filter({ status: value($event) })">
          <option value="">Todas</option>
          @for (s of statuses; track s) {
            <option [value]="s" [selected]="s === status()">{{ labels[s] }}</option>
          }
        </select>
      </label>
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
      @if (active()) {
        <button class="btn btn-quiet" (click)="clear()">Quitar filtros</button>
      }
    </div>
    <mw-purchases class="panel" [filters]="filters()" />
  `,
})
export class PurchasesPage {
  readonly q = input<string>();
  readonly status = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly router = inject(Router);
  protected readonly tabs = COSTS_TABS;
  protected readonly statuses = PURCHASE_STATUSES;
  protected readonly labels = PURCHASE_STATUS_LABELS;
  protected readonly filters = computed(() => {
    const all = { q: this.q(), status: this.status(), from: this.from(), to: this.to() };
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
