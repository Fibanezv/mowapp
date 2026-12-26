import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CustomerView, OrderDetail, OrderLineView, OrganizationView } from '@mowapp/shared';
import { longDate, money, num, price, quantity } from '../core/format';
import { live } from '../core/records';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';

/** Albarán de un pedido, para imprimirlo o guardarlo en PDF desde el navegador. */
@Component({
  selector: 'mw-delivery-note',
  imports: [Icon, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium print:hidden"
      [routerLink]="['/ventas/pedidos', id()]"
      ><mw-icon name="left" [size]="18" />Pedido {{ order()?.number }}</a
    >
    <header class="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <h1 class="title text-2xl">Albarán</h1>
      <div class="flex flex-wrap items-center gap-4">
        <label class="flex min-h-11 items-center gap-2 font-medium"
          ><input
            type="checkbox"
            class="accent-primary size-5"
            [checked]="prices()"
            (change)="prices.set(!prices())"
          />Con precios</label
        >
        <button class="btn btn-primary" [disabled]="!ready()" (click)="print()">
          <mw-icon name="print" [size]="18" />Imprimir o guardar en PDF
        </button>
      </div>
    </header>
    @if (ready()) {
      @let o = order()!;
      <!-- Papel: siempre claro, también con el tema oscuro. -->
      <article class="paper border-line mx-auto max-w-[50rem] rounded-[8px] border p-6 sm:p-10">
        <header class="flex flex-wrap justify-between gap-6">
          <div class="min-w-0 text-sm">
            <p class="text-lg font-semibold">{{ company()?.name }}</p>
            @for (line of from(); track line) {
              <p>{{ line }}</p>
            }
          </div>
          <div class="text-right text-sm">
            <h2 class="text-xl font-semibold">Albarán {{ o.number }}</h2>
            <p>{{ date() }}</p>
          </div>
        </header>
        <section class="mt-8 grid gap-6 text-sm sm:grid-cols-2" aria-label="Cliente">
          <div>
            <h3 class="quiet">Cliente</h3>
            <p class="text-base font-medium">{{ o.customer }}</p>
            @for (line of to(); track line) {
              <p class="break-words">{{ line }}</p>
            }
          </div>
          @if (o.deliveryAddress) {
            <div>
              <h3 class="quiet">Entregar en</h3>
              <p class="break-words whitespace-pre-line">{{ o.deliveryAddress }}</p>
            </div>
          }
        </section>
        <table class="mt-8 w-full text-left text-sm">
          <thead>
            <tr>
              <th scope="col">Producto</th>
              <th scope="col" class="text-right">Cantidad</th>
              @if (prices()) {
                <th scope="col" class="text-right">Precio</th>
                <th scope="col" class="text-right">Importe</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (l of o.lines; track l.id) {
              <tr>
                <td>
                  {{ l.description }}
                  @if (l.lot) {
                    <span class="quiet block">Lote {{ l.lot }}</span>
                  }
                </td>
                <td class="text-right whitespace-nowrap tabular-nums">{{ amount(l) }}</td>
                @if (prices()) {
                  <td class="text-right whitespace-nowrap tabular-nums">{{ price(l.unitPrice) }}</td>
                  <td class="text-right whitespace-nowrap tabular-nums">{{ money(l.totalCents) }}</td>
                }
              </tr>
            }
          </tbody>
          @if (prices()) {
            <tfoot>
              <tr>
                <th scope="row" colspan="3" class="text-right">Total</th>
                <td class="text-right text-base font-semibold whitespace-nowrap tabular-nums">
                  {{ money(total()) }}
                </td>
              </tr>
            </tfoot>
          }
        </table>
        <footer class="mt-14 grid grid-cols-2 gap-10 text-sm">
          <p class="signature">Entregado por</p>
          <p class="signature">Recibido por</p>
        </footer>
      </article>
    } @else if (failed()) {
      <mw-state
        kind="error"
        title="No se ha podido preparar el albarán"
        action="Reintentar"
        (act)="retry()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
  styles: `
    .paper {
      background: #fff;
      color: #1c2420;
    }
    .quiet {
      color: #55605a;
      font-size: 0.8125rem;
    }
    th {
      font-weight: 600;
    }
    th,
    td {
      border-bottom: 1px solid #d5dad6;
      padding: 0.5rem 0.25rem;
      vertical-align: top;
    }
    tfoot th,
    tfoot td {
      border: 0;
    }
    .signature {
      border-top: 1px solid #55605a;
      padding-top: 0.375rem;
      margin-top: 3rem;
    }
    @media print {
      .paper {
        max-width: none;
        border: 0;
        padding: 0;
      }
      tr {
        break-inside: avoid;
      }
    }
  `,
})
export class DeliveryNotePage {
  readonly id = input.required<string>();
  protected readonly money = money;
  protected readonly price = price;
  private readonly orders = live<OrderDetail>(() => `/api/v1/orders/${this.id()}`);
  protected readonly order = computed(() => (this.orders.hasValue() ? this.orders.value() : null));
  private readonly companies = live<OrganizationView>(() => '/api/v1/organization');
  protected readonly company = computed(() => (this.companies.hasValue() ? this.companies.value() : null));
  private readonly customers = live<CustomerView>(() =>
    this.order() ? `/api/v1/customers/${this.order()!.customerId}` : undefined,
  );
  private readonly customer = computed(() => (this.customers.hasValue() ? this.customers.value() : null));
  private readonly all = [this.orders, this.companies, this.customers];
  protected readonly ready = computed(() => !!this.order() && !!this.company() && !!this.customer());
  protected readonly failed = computed(() => this.all.some((r) => r.status() === 'error'));
  protected readonly prices = signal(true);

  protected readonly from = computed(() => {
    const c = this.company();
    return [c?.taxId && `NIF ${c.taxId}`, c?.address, c?.phone].filter((l): l is string => !!l);
  });
  protected readonly to = computed(() => {
    const c = this.customer();
    return [c?.taxId && `NIF ${c.taxId}`, c?.address, c?.phone].filter((l): l is string => !!l);
  });
  protected readonly date = computed(() => longDate(this.order()!.deliveredAt ?? this.order()!.date));
  /** Lo que se entregó: lo devuelto después no cambia el albarán. */
  protected readonly total = computed(() => this.order()!.lines.reduce((s, l) => s + l.totalCents, 0));

  protected amount(l: OrderLineView) {
    return l.unit ? quantity(l.quantity, l.unit) : num(l.quantity, 3);
  }
  protected retry() {
    for (const r of this.all) if (r.status() === 'error') r.reload();
  }
  protected print() {
    // El nombre que propone el navegador al guardar en PDF es el título.
    const title = document.title;
    document.title = `Albarán ${this.order()!.number}, ${this.order()!.customer}`;
    window.print();
    document.title = title;
  }
}
