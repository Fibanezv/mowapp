import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PURCHASE_STATUS_LABELS, PURCHASE_STATUSES } from '@mowapp/shared';
import { chosen, Filters } from '../ui/filters';
import { DateRange } from '../ui/date-range';
import { Icon } from '../ui/icon';
import { CostsEditors } from './costs-editors';
import { PurchaseList } from './purchase-list';
import { PageTitle } from '../shell/page-title';

/** Los filtros viven en la dirección, como en los pedidos. */
@Component({
  selector: 'mw-purchases-page',
  imports: [Filters, DateRange, Icon, PageTitle, PurchaseList, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium" routerLink="/costes"
      ><mw-icon name="left" [size]="18" />Costes</a
    >
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Compras</h1>
      <button class="btn btn-primary" (click)="editors.purchase()">
        <mw-icon name="plus" />Nueva compra
      </button>
    </header>
    <mw-filters class="mb-4" [count]="chosen(status(), from() || to())">
      <label search class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Proveedor, factura o artículo"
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
    </mw-filters>
    <mw-purchases class="panel" [filters]="filters()" />
  `,
})
export class PurchasesPage {
  protected readonly chosen = chosen;
  readonly q = input<string>();
  readonly status = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly router = inject(Router);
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
