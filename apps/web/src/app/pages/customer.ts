import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CustomerView, OrderView, Page } from '@mowapp/shared';
import { type Action, More } from '../ui/more';
import { longDate, money, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { type Part, Split } from '../ui/split';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { SalesMetrics } from '../widgets/sales-metrics';
import { OrderList } from './order-list';
import { CUSTOMER_PAGES } from './place-tabs';
import { SalesEditors } from './sales-editors';

/** Ficha de un cliente: lo que debe, sus datos, lo que compra y sus pedidos. */
@Component({
  selector: 'mw-customer',
  imports: [More, Icon, Initials, OrderList, RouterLink, SalesMetrics, Split, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/clientes"
      ><mw-icon name="left" [size]="18" />Clientes</a
    >
    @if (customer(); as c) {
      <section [attr.aria-label]="'Ficha de ' + c.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-initials class="size-12 rounded-full text-lg" [name]="c.name" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ c.name }}</h1>
              <p class="text-ink-2">{{ c.archived ? 'Cliente archivado' : 'Cliente' }}</p>
            </div>
          </div>
          @if (session.can('sales.manage')) {
            <div class="flex flex-wrap gap-2">
              @if (c.archived) {
                <button class="btn btn-primary" (click)="restore(c)">
                  <mw-icon name="undo" [size]="18" />Recuperar
                </button>
              } @else {
                <button class="btn btn-edit" (click)="edit(c)">
                  <mw-icon name="edit" [size]="18" />Editar
                </button>
                <button class="btn btn-primary" (click)="editors.order(undefined, c.id)">
                  <mw-icon name="plus" />Nuevo pedido
                </button>
                <mw-more [name]="c.name" [actions]="more(c)" />
              }
            </div>
          }
        </header>
        <mw-tabs label="Ficha del cliente" [tabs]="tabs()" />
        @if (ver() === 'pedidos') {
          <section class="panel" aria-label="Pedidos">
            @if (c.orders) {
              <mw-orders [filters]="filters()" />
            } @else {
              <mw-state class="p-5" title="Todavía no tiene pedidos" />
            }
          </section>
        } @else {
          <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
            <section class="panel p-5" aria-label="Saldo">
              <h2 class="title">{{ balance() < 0 ? 'Hay que devolverle' : 'Por cobrar' }}</h2>
              <p class="figure mt-1 mb-5 text-4xl">{{ money(abs(balance())) }}</p>
              @if (c.soldCents) {
                <mw-split [parts]="split()" />
              }
              <dl class="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                @for (f of status(); track f[0]) {
                  <div class="min-w-0">
                    <dt class="text-ink-2 text-sm">{{ f[0] }}</dt>
                    <dd class="font-medium tabular-nums">{{ f[1] }}</dd>
                  </div>
                }
              </dl>
            </section>
            <section class="panel p-5" aria-label="Datos del cliente">
              <h2 class="title mb-2">Datos</h2>
              <dl class="text-sm">
                @for (f of facts(); track f.label) {
                  <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                    <dt class="text-ink-2 shrink-0">{{ f.label }}</dt>
                    <dd class="min-w-0 text-right font-medium break-words">
                      @if (f.href && f.value) {
                        <a class="underline underline-offset-4" [href]="f.href">{{ f.value }}</a>
                      } @else {
                        {{ f.value || 'Sin anotar' }}
                      }
                    </dd>
                  </div>
                }
              </dl>
              @if (c.notes) {
                <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ c.notes }}</p>
              }
            </section>
          </div>
          <mw-sales-metrics class="mb-4" fixed [customerId]="c.id" [from]="from() ?? ''" [to]="to() ?? ''" />
          <section class="panel min-w-0" aria-labelledby="ultimos">
            <h2 id="ultimos" class="title border-line border-b">
              <a
                class="flex min-h-14 items-center px-5 underline-offset-4 hover:underline"
                [routerLink]="base() + '/pedidos'"
                >Últimos pedidos</a
              >
            </h2>
            @if (c.orders) {
              <mw-orders brief [filters]="filters()" />
            } @else {
              <mw-state class="p-5" title="Todavía no tiene pedidos" />
            }
          </section>
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Cliente</h1>
      @if (resource.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir este cliente"
          action="Reintentar"
          (act)="resource.reload()"
        />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class CustomerPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<(typeof CUSTOMER_PAGES)[number]['id']>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(SalesEditors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly abs = Math.abs;
  protected readonly resource = live<CustomerView>(() => `/api/v1/customers/${this.id()}`);
  private readonly late = live<Page<OrderView>>(
    () => `/api/v1/orders?customerId=${this.id()}&payment=overdue&pageSize=100`,
  );
  private readonly last = live<Page<OrderView>>(() => `/api/v1/orders?customerId=${this.id()}&pageSize=1`);
  protected readonly customer = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly filters = computed(() => ({ customerId: this.id() }));
  protected readonly base = computed(() => `/clientes/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...CUSTOMER_PAGES.map((p) => ({ path: `${this.base()}/${p.id}`, label: p.label })),
  ]);
  protected readonly balance = computed(() => {
    const c = this.customer();
    return c ? c.soldCents - c.paidCents : 0;
  });
  private readonly overdue = computed(() =>
    (this.late.hasValue() ? this.late.value().items : []).reduce((s, o) => s + o.totalCents - o.paidCents, 0),
  );
  protected readonly split = computed((): Part[] => {
    const c = this.customer()!;
    const paid = Math.min(c.paidCents, c.soldCents);
    return [
      { name: 'Cobrado', value: paid, text: money(paid) },
      {
        name: 'Pendiente',
        value: c.soldCents - paid,
        text: money(c.soldCents - paid),
        tone: 'rest',
      },
    ];
  });
  protected readonly status = computed(() => {
    const c = this.customer()!;
    const last = this.last.hasValue() ? this.last.value().items[0] : null;
    const rows: [string, string][] = [
      ['Ventas', money(c.soldCents)],
      ['Pedidos', num(c.orders)],
    ];
    if (this.overdue()) rows.push(['Vencido', money(this.overdue())]);
    if (last) rows.push(['Último pedido', longDate(last.date)]);
    return rows;
  });
  protected readonly facts = computed(() => {
    const c = this.customer()!;
    return [
      { label: 'NIF', value: c.taxId, href: '' },
      { label: 'Teléfono', value: c.phone, href: `tel:${c.phone?.replace(/[^\d+]/g, '')}` },
      { label: 'Correo', value: c.email, href: `mailto:${c.email}` },
      { label: 'Dirección', value: c.address, href: '' },
      { label: 'Entrega', value: c.deliveryAddress || (c.address && 'En la misma dirección'), href: '' },
    ];
  });
  protected async edit(c: CustomerView) {
    if (!(await this.editors.customer(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<CustomerView>(`/customers/${c.id}`).catch(() => null);
    if (!left) await this.router.navigate(['/clientes']);
  }
  protected readonly more = (c: CustomerView): Action[] => [
    { label: 'Archivar', icon: 'archive', run: () => this.archive(c) },
  ];
  protected async archive(c: CustomerView) {
    if (await this.records.archive(`/customers/${c.id}`, c.name)) await this.router.navigate(['/clientes']);
  }
  protected restore(c: CustomerView) {
    return this.records.run('POST', `/customers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
