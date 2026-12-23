import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CustomerView } from '@mowapp/shared';
import { money } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { OrderList } from './order-list';
import { SalesEditors } from './sales-editors';

/** Ficha de un cliente: sus datos, lo que debe y sus pedidos. */
@Component({
  selector: 'mw-customer',
  imports: [Icon, OrderList, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-6xl' },
  template: `
    <a
      class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/ventas/clientes"
      ><mw-icon name="left" [size]="18" />Clientes</a
    >
    @if (customer(); as c) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 class="title text-2xl break-words">{{ c.name }}</h1>
        @if (session.can('sales.manage')) {
          <div class="flex flex-wrap gap-2">
            @if (c.archived) {
              <button class="btn btn-primary" (click)="restore(c)">Recuperar</button>
            } @else {
              <button class="btn btn-quiet" (click)="edit(c)">Editar</button>
              <button class="btn btn-quiet" (click)="archive(c)">Archivar</button>
              <button class="btn btn-primary" (click)="editors.order(undefined, c.id)">
                <mw-icon name="plus" />Nuevo pedido
              </button>
            }
          </div>
        }
      </header>
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <section class="panel p-5" aria-label="Saldo y datos">
          <p class="text-ink-2 text-sm">{{ balance() < 0 ? 'Hay que devolverle' : 'Por cobrar' }}</p>
          <p class="figure text-3xl">{{ money(abs(balance())) }}</p>
          <dl class="mt-4 text-sm">
            @for (f of facts(); track f.label) {
              <div class="border-line flex justify-between gap-4 border-t py-2">
                <dt class="text-ink-2">{{ f.label }}</dt>
                <dd class="min-w-0 text-right font-medium break-words">
                  @if (f.href) {
                    <a class="underline underline-offset-4" [href]="f.href">{{ f.value }}</a>
                  } @else {
                    {{ f.value }}
                  }
                </dd>
              </div>
            }
          </dl>
          @if (c.notes) {
            <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ c.notes }}</p>
          }
        </section>
        <section class="panel min-w-0" aria-labelledby="pedidos">
          <h2 id="pedidos" class="title border-line border-b px-5 py-4">Pedidos</h2>
          @if (c.orders) {
            <mw-orders [filters]="filters()" />
          } @else {
            <mw-state class="p-5" title="Todavía no tiene pedidos" />
          }
        </section>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Cliente</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir este cliente"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Cliente</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class CustomerPage {
  readonly id = input.required<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(SalesEditors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly abs = Math.abs;
  protected readonly resource = live<CustomerView>(() => `/api/v1/customers/${this.id()}`);
  protected readonly customer = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly filters = computed(() => ({ customerId: this.id() }));
  protected readonly balance = computed(() => {
    const c = this.customer();
    return c ? c.soldCents - c.paidCents : 0;
  });
  protected readonly facts = computed(() => {
    const c = this.customer();
    if (!c) return [];
    const rows: { label: string; value: string | null; href?: string }[] = [
      { label: 'Vendido', value: money(c.soldCents) },
      { label: 'Cobrado', value: money(c.paidCents) },
      { label: 'NIF', value: c.taxId },
      { label: 'Teléfono', value: c.phone, href: `tel:${c.phone?.replace(/[^\d+]/g, '')}` },
      { label: 'Correo', value: c.email, href: `mailto:${c.email}` },
      { label: 'Dirección', value: c.address },
      { label: 'Entrega', value: c.deliveryAddress },
    ];
    return rows.filter((r) => r.value);
  });

  protected async edit(c: CustomerView) {
    if (!(await this.editors.customer(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<CustomerView>(`/customers/${c.id}`).catch(() => null);
    if (!left) await this.router.navigate(['/ventas/clientes']);
  }
  protected async archive(c: CustomerView) {
    if (await this.records.archive(`/customers/${c.id}`, c.name))
      await this.router.navigate(['/ventas/clientes']);
  }
  protected restore(c: CustomerView) {
    return this.records.run('POST', `/customers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
