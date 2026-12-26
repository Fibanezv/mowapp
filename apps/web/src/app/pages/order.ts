import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type CustomerView,
  type OrderDetail,
  type OrderView,
  type Page,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type PaymentView,
  pendingCents,
  type ReturnView,
} from '@mowapp/shared';
import { longDate, money, num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Confirm } from '../ui/confirm';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { type Step, Steps } from '../ui/steps';
import { Contact } from '../widgets/contact';
import { paymentState, SalesEditors } from './sales-editors';

/** Ficha de un pedido. Arriba, lo que toca hacer ahora; debajo, sus productos, devoluciones y cobros. */
@Component({
  selector: 'mw-order',
  imports: [Contact, Icon, RouterLink, State, Steps],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/ventas/pedidos"
      ><mw-icon name="left" [size]="18" />Ventas</a
    >
    @if (order(); as o) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="title text-2xl">Pedido {{ o.number }}</h1>
          <a class="break-words underline underline-offset-4" [routerLink]="['/clientes', o.customerId]">{{
            o.customer
          }}</a>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (o.status === 'confirmed' || o.status === 'delivered') {
            <a class="btn btn-quiet" [routerLink]="['/ventas/pedidos', o.id, 'albaran']"
              ><mw-icon name="print" [size]="18" />Albarán</a
            >
          }
          @if (canEdit()) {
            @switch (o.status) {
              @case ('draft') {
                <button class="btn btn-danger" (click)="remove(o)">
                  <mw-icon name="trash" [size]="18" />Eliminar
                </button>
                <button class="btn btn-edit" (click)="editors.order(o)">
                  <mw-icon name="edit" [size]="18" />Editar
                </button>
                <button class="btn btn-primary" (click)="act(o, 'confirm', 'Pedido confirmado')">
                  Confirmar
                </button>
              }
              @case ('confirmed') {
                <button class="btn btn-danger" (click)="cancel(o)">Anular</button>
                <button class="btn btn-edit" (click)="editors.order(o)">
                  <mw-icon name="edit" [size]="18" />Editar
                </button>
                <button class="btn btn-primary" (click)="editors.deliver(o)">Entregar</button>
              }
              @case ('delivered') {
                @if (!returned()) {
                  <button class="btn btn-quiet" (click)="undo(o)">
                    <mw-icon name="undo" [size]="18" />Deshacer entrega
                  </button>
                }
                <button class="btn btn-edit" (click)="editors.terms(o)">
                  <mw-icon name="edit" [size]="18" />Editar
                </button>
                @if (returnable()) {
                  <button class="btn btn-primary" (click)="editors.giveBack(o)">
                    <mw-icon name="plus" [size]="18" />Anotar devolución
                  </button>
                }
              }
            }
          }
        </div>
      </header>
      @if (steps().length) {
        <mw-steps class="panel mb-4 px-5 py-4" [steps]="steps()" />
      }
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div class="contents min-w-0 gap-4 lg:grid">
          <section class="panel p-5" aria-label="Situación">
            <p class="text-ink-2 text-sm">Total</p>
            <p class="figure text-3xl" [class.line-through]="o.status === 'cancelled'">
              {{ money(o.totalCents) }}
            </p>
            <p class="text-ink-2 mt-1">{{ explain(o) }}</p>
            @if (canEdit() && pending()) {
              <button class="btn btn-primary mt-4 w-full" (click)="editors.payment(o)">
                {{ pending() > 0 ? 'Anotar cobro' : 'Anotar dinero devuelto' }}
              </button>
            }
            <dl class="mt-4 text-sm">
              @for (f of facts(); track f.label) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f.label }}</dt>
                  <dd class="min-w-0 text-right font-medium break-words" [class.text-danger]="f.warn">
                    {{ f.value }}
                  </dd>
                </div>
              }
            </dl>
            @if (o.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ o.notes }}</p>
            }
          </section>
          @if (customer(); as c) {
            <mw-contact
              class="max-lg:order-last"
              title="Cliente"
              [party]="c"
              [link]="['/clientes', c.id]"
              othersTitle="Sus otros pedidos"
              [others]="others()"
            />
          }
        </div>
        <div class="grid min-w-0 gap-4">
          <section class="panel" aria-labelledby="productos">
            <h2 id="productos" class="title border-line border-b px-5 py-4">Productos</h2>
            <ul>
              @for (l of o.lines; track l.id) {
                <li
                  class="border-line flex items-baseline justify-between gap-4 border-b px-5 py-3 leading-snug last:border-0"
                >
                  <div class="min-w-0">
                    <p class="font-medium break-words">
                      @if (l.itemId) {
                        <a
                          class="underline-offset-4 hover:underline"
                          [routerLink]="['/almacen/articulos', l.itemId]"
                          >{{ l.description }}</a
                        >
                      } @else {
                        {{ l.description }}
                      }
                    </p>
                    <p class="text-ink-2 text-sm">
                      {{ amount(l.quantity, l.unit) }} a {{ price(l.unitPrice) }}
                    </p>
                    @if (l.returned) {
                      <p class="text-sm">Devuelto: {{ amount(l.returned, l.unit) }}</p>
                    }
                    @if (l.plotId) {
                      <a
                        class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                        [routerLink]="['/campo/parcelas', l.plotId]"
                        >De {{ l.plot }}</a
                      >
                    }
                    @if (l.lot) {
                      <a
                        class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                        [routerLink]="['/almacen/lotes', l.lotId]"
                        >Lote {{ l.lot }}</a
                      >
                    }
                  </div>
                  <p class="font-medium whitespace-nowrap tabular-nums">{{ money(l.totalCents) }}</p>
                </li>
              }
            </ul>
          </section>
          @if (o.returns.length) {
            <section class="panel" aria-labelledby="devoluciones">
              <h2 id="devoluciones" class="title border-line border-b px-5 py-4">Devoluciones</h2>
              <ul>
                @for (r of o.returns; track r.id) {
                  <li
                    class="border-line flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-5 py-3 leading-snug last:border-0"
                  >
                    <div class="min-w-0 flex-1 basis-48">
                      <p class="font-medium break-words">{{ contents(r) }}</p>
                      <p class="text-ink-2 text-sm">{{ about(r.date, r.reason, r.author) }}</p>
                    </div>
                    <p class="text-right whitespace-nowrap tabular-nums">
                      <span [class]="r.cancelled ? 'text-ink-2 line-through' : 'font-medium'"
                        >−{{ money(r.amountCents) }}</span
                      >
                      @if (r.cancelled) {
                        <span class="text-ink-2 block text-sm">Anulada</span>
                      }
                    </p>
                    @if (canEdit() && !r.cancelled) {
                      <button
                        class="btn btn-danger px-3"
                        [attr.aria-label]="'Anular la devolución de ' + contents(r)"
                        (click)="cancelReturn(r)"
                      >
                        Anular
                      </button>
                    }
                  </li>
                }
              </ul>
            </section>
          }
          @if (o.status !== 'draft') {
            <section class="panel" aria-labelledby="cobros">
              <h2 id="cobros" class="title border-line border-b px-5 py-4">Cobros</h2>
              <ul>
                @for (p of o.payments; track p.id) {
                  <li
                    class="border-line flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-5 py-3 leading-snug last:border-0"
                  >
                    <div class="min-w-0 flex-1 basis-48">
                      <p class="font-medium">
                        {{ p.amountCents < 0 ? 'Dinero devuelto, ' : '' }}{{ methods[p.method] }}
                      </p>
                      <p class="text-ink-2 text-sm break-words">{{ about(p.date, p.notes, p.author) }}</p>
                    </div>
                    <p class="text-right whitespace-nowrap tabular-nums">
                      <span [class]="p.cancelled ? 'text-ink-2 line-through' : 'font-medium'">{{
                        signed(p.amountCents)
                      }}</span>
                      @if (p.cancelled) {
                        <span class="text-ink-2 block text-sm">Anulado</span>
                      }
                    </p>
                    @if (canEdit() && !p.cancelled) {
                      <button
                        class="btn btn-danger px-3"
                        [attr.aria-label]="'Anular el cobro de ' + signed(p.amountCents)"
                        (click)="cancelPayment(p)"
                      >
                        Anular
                      </button>
                    }
                  </li>
                } @empty {
                  <li class="text-ink-2 px-5 py-4">Todavía no se ha cobrado nada.</li>
                }
              </ul>
            </section>
          }
        </div>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Pedido</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir este pedido"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Pedido</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class OrderPage {
  readonly id = input.required<string>();
  protected readonly editors = inject(SalesEditors);
  private readonly session = inject(Session);
  private readonly records = inject(Records);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly price = price;
  protected readonly methods = PAYMENT_METHOD_LABELS;
  protected readonly canEdit = computed(() => this.session.can('sales.manage'));
  protected readonly resource = live<OrderDetail>(() => `/api/v1/orders/${this.id()}`);
  protected readonly order = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly pending = computed(() => (this.order() ? pendingCents(this.order()!) : 0));
  protected readonly returned = computed(() => !!this.order()?.returns.some((r) => !r.cancelled));
  protected readonly returnable = computed(() => !!this.order()?.lines.some((l) => l.returned < l.quantity));
  /** Un pedido anulado ya no sigue los pasos. */
  protected readonly steps = computed((): Step[] => {
    const o = this.order();
    if (!o || o.status === 'cancelled') return [];
    const left = this.pending();
    const sent = o.status === 'delivered';
    return [
      { label: 'Borrador', note: longDate(o.date), done: true },
      {
        label: 'Confirmado',
        note: o.status === 'draft' ? 'Al confirmarlo se reserva' : '',
        done: o.status !== 'draft',
      },
      { label: 'Entregado', note: o.deliveredAt ? longDate(o.deliveredAt) : '', done: sent },
      {
        label: 'Cobrado',
        note: left > 0 ? `Faltan ${money(left)}` : left < 0 ? `Hay que devolver ${money(-left)}` : '',
        done: o.status !== 'draft' && !left,
      },
    ];
  });
  private readonly party = live<CustomerView>(() => {
    const id = this.order()?.customerId;
    return id ? `/api/v1/customers/${id}` : undefined;
  });
  protected readonly customer = computed(() => (this.party.hasValue() ? this.party.value() : null));
  private readonly history = live<Page<OrderView>>(() => {
    const customerId = this.order()?.customerId;
    return customerId ? { url: '/api/v1/orders', params: { customerId, pageSize: 5 } } : undefined;
  });
  protected readonly others = computed(() =>
    (this.history.hasValue() ? this.history.value().items : [])
      .filter((o) => o.id !== this.id())
      .slice(0, 4)
      .map((o) => ({
        id: o.id,
        link: ['/ventas/pedidos', o.id],
        name: `Pedido ${o.number}`,
        detail: `${longDate(o.date)}, ${ORDER_STATUS_LABELS[o.status].toLowerCase()}`,
        total: money(o.totalCents),
      })),
  );
  protected readonly facts = computed(() => {
    const o = this.order();
    if (!o) return [];
    const state = paymentState(o);
    const rows: { label: string; value: string | null; warn?: boolean }[] = [
      { label: 'Estado', value: ORDER_STATUS_LABELS[o.status] },
      { label: 'Fecha', value: longDate(o.date) },
      { label: 'Fecha de entrega', value: o.deliveredAt && longDate(o.deliveredAt) },
      { label: 'Devuelto', value: o.returnedCents ? money(o.returnedCents) : null },
      { label: 'Cobrado', value: o.paidCents ? money(o.paidCents) : null },
      { label: 'Por cobrar', value: state.text === '–' ? null : state.text, warn: state.warn },
      { label: 'Cobrar antes del', value: o.dueAt && longDate(o.dueAt) },
      { label: 'Entregar en', value: o.deliveryAddress },
      { label: 'Anotado por', value: o.author },
    ];
    return rows.filter((r) => r.value);
  });

  protected explain(o: OrderDetail) {
    return {
      draft: 'Es un borrador: todavía no reserva nada.',
      confirmed: 'Los productos están reservados hasta que se entregue.',
      delivered: 'Los productos ya han salido del almacén.',
      cancelled: 'Está anulado y no cuenta como venta.',
    }[o.status];
  }
  protected amount(n: number, unit: string | null) {
    return unit ? quantity(n, unit) : num(n, 3);
  }
  protected signed(cents: number) {
    return `${cents < 0 ? '−' : ''}${money(Math.abs(cents))}`;
  }
  protected contents(r: ReturnView) {
    return r.lines.map((l) => `${l.description} (${this.amount(l.quantity, l.unit)})`).join(', ');
  }
  protected about(date: string, text: string | null, author: string | null) {
    return [longDate(date), text, author].filter(Boolean).join(', ');
  }

  protected act(o: OrderDetail, action: string, done: string) {
    return this.records.run('POST', `/orders/${o.id}/${action}`, done);
  }
  protected async remove(o: OrderDetail) {
    if (await this.records.remove(`/orders/${o.id}`, `el pedido ${o.number}`))
      await this.router.navigate(['/ventas/pedidos']);
  }
  protected async cancel(o: OrderDetail) {
    const ok = await this.confirm.ask({
      title: `¿Anular el pedido ${o.number}?`,
      text: 'Los productos dejan de estar reservados. El pedido queda en el historial y no se puede recuperar.',
      action: 'Anular pedido',
    });
    if (ok) await this.act(o, 'cancel', 'Pedido anulado');
  }
  protected async undo(o: OrderDetail) {
    const ok = await this.confirm.ask({
      title: '¿Deshacer la entrega?',
      text: 'Los productos vuelven al almacén y quedan reservados para este pedido.',
      action: 'Deshacer entrega',
    });
    if (ok) await this.act(o, 'undo-delivery', 'Entrega deshecha');
  }
  protected async cancelReturn(r: ReturnView) {
    const ok = await this.confirm.ask({
      title: '¿Anular esta devolución?',
      text: `${this.contents(r)}: vuelve a constar como entregado y sale del almacén.`,
      action: 'Anular devolución',
    });
    if (ok) await this.records.run('POST', `/returns/${r.id}/cancel`, 'Devolución anulada');
  }
  protected async cancelPayment(p: PaymentView) {
    const ok = await this.confirm.ask({
      title: '¿Anular este cobro?',
      text: `${this.signed(p.amountCents)} dejarán de contar como cobrados. Queda en el historial.`,
      action: 'Anular cobro',
    });
    if (ok) await this.records.run('POST', `/payments/${p.id}/cancel`, 'Cobro anulado');
  }
}
