import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { Router } from '@angular/router';
import { ORDER_STATUS_LABELS, type OrderView, type Page } from '@mowapp/shared';
import { longDate, money } from '../core/format';
import { live } from '../core/records';
import { type Column, DataTable } from '../ui/data-table';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { paymentState } from './sales-editors';

/** Pedidos de todos los clientes o de uno solo. */
@Component({
  selector: 'mw-orders',
  imports: [DataTable, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (first()) {
      <mw-state
        class="p-5"
        title="Todavía no hay pedidos"
        text="Cuando guardes uno aparecerá aquí, con su estado y lo que falta por cobrar."
      >
        <mw-scene name="orders" />
      </mw-state>
    } @else {
      <mw-table
        caption="Pedidos"
        openLabel="Ver pedido"
        [columns]="columns()"
        [page]="data()"
        [sort]="sort()"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="always"
        [paged]="!brief()"
        (edit)="open($event)"
        (sortChange)="order($event)"
        (go)="page.set($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class OrderList {
  /** Los que admite la API: búsqueda, estado, cobro, cliente y fechas. */
  readonly filters = input.required<Record<string, string>>();
  /** Solo las últimas, sin páginas. */
  readonly brief = input(false, { transform: booleanAttribute });
  private readonly router = inject(Router);
  protected readonly always = () => true;
  protected readonly sort = linkedSignal<string>(() => (this.filters()['payment'] ? 'due' : '-date'));
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly columns = computed(() => {
    const oneCustomer = !!this.filters()['customerId'];
    const list: Column<OrderView>[] = [
      { label: 'Pedido', text: (o) => (oneCustomer ? `Pedido ${o.number}` : `${o.number}, ${o.customer}`) },
      { label: 'Fecha', sort: 'date', text: (o) => longDate(o.date) },
      { label: 'Estado', text: (o) => ORDER_STATUS_LABELS[o.status] },
      { label: 'Vence', sort: 'due', text: (o) => (o.dueAt ? longDate(o.dueAt) : '–') },
      { label: 'Por cobrar', numeric: true, text: (o) => paymentState(o).text },
      { label: 'Total', sort: 'total', numeric: true, text: (o) => money(o.totalCents) },
    ];
    return list;
  });
  protected readonly list = live<Page<OrderView>>(() => ({
    url: '/api/v1/orders',
    params: {
      ...this.filters(),
      sort: this.sort(),
      page: this.page(),
      ...(this.brief() && { pageSize: 5 }),
    },
  }));
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<OrderView> | null, Page<OrderView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });

  /** Ni un pedido, sin contar filtros. */
  protected readonly first = computed(() => this.data()?.total === 0 && !Object.keys(this.filters()).length);

  protected order(sort: string) {
    this.sort.set(sort);
    this.page.set(1);
  }
  protected open(o: OrderView) {
    void this.router.navigate(['/ventas/pedidos', o.id]);
  }
}
