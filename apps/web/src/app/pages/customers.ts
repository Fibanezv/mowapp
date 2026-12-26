import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CustomerView } from '@mowapp/shared';
import { money } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { SALES_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { SalesEditors } from './sales-editors';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'mw-customers-page',
  imports: [Archived, Icon, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Clientes</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="customers" to="/ventas/clientes" [open]="archived()" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.customer()">
            <mw-icon name="plus" />Nuevo cliente
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Ventas" [tabs]="tabs" />
    <label class="mb-4 block max-w-xs"
      ><span class="mb-1 block text-sm font-semibold">Buscar</span>
      <input class="field" type="search" placeholder="Nombre, NIF o teléfono" (input)="search($event)" />
    </label>
    <section class="panel max-w-5xl has-[mw-scene]:max-w-none" aria-label="Clientes">
      @if (list.status() === 'error') {
        <mw-state
          class="p-5"
          kind="error"
          title="No se ha podido cargar la lista"
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="p-5" kind="loading" />
      } @else {
        <ul>
          @for (c of rows(); track c.id) {
            <li class="border-line flex items-center gap-3 border-b last:border-0">
              <a
                class="hover:bg-sunken flex min-h-16 min-w-0 flex-1 items-center gap-4 px-5 py-3 leading-snug"
                [routerLink]="['/ventas/clientes', c.id]"
              >
                <span class="min-w-0 flex-1"
                  ><span class="block font-medium break-words">{{ c.name }}</span
                  ><span class="text-ink-2 text-sm break-words">{{ detail(c) }}</span></span
                >
                @if (balance(c); as b) {
                  <span class="text-right"
                    ><span class="block font-medium whitespace-nowrap tabular-nums">{{ money(abs(b)) }}</span
                    ><span class="text-ink-2 text-sm">{{ b > 0 ? 'Por cobrar' : 'A devolver' }}</span></span
                  >
                }
                <mw-icon class="text-ink-2" name="right" [size]="18" />
              </a>
              @if (archived() && canEdit()) {
                <button
                  class="btn btn-quiet mr-4"
                  [attr.aria-label]="'Recuperar ' + c.name"
                  (click)="restore(c)"
                >
                  Recuperar
                </button>
              }
            </li>
          } @empty {
            <li class="p-5">
              <mw-state [title]="empty().title" [text]="empty().text">
                @if (empty().first) {
                  <mw-scene name="customers" />
                }
              </mw-state>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class CustomersPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly editors = inject(SalesEditors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  protected readonly tabs = SALES_TABS;
  protected readonly money = money;
  protected readonly abs = Math.abs;
  protected readonly q = signal('');
  protected readonly canEdit = computed(() => this.session.can('sales.manage'));
  protected readonly list = live<CustomerView[]>(() => `/api/v1/customers?archived=${this.archived()}`);
  protected readonly rows = computed(() => {
    const words = plain(this.q()).split(/\s+/).filter(Boolean);
    return (this.list.hasValue() ? this.list.value() : []).filter((c) =>
      words.every((w) => plain(`${c.name} ${c.taxId ?? ''} ${c.phone ?? ''}`).includes(w)),
    );
  });
  protected readonly empty = computed(() => {
    if (this.q()) return { title: 'Nada con estos filtros', text: 'Prueba con otra palabra.', first: false };
    if (this.archived()) return { title: 'No hay nadie archivado', text: '', first: false };
    return {
      title: 'Todavía no hay clientes',
      text: 'Añade a quien compra para poder hacer pedidos.',
      first: true,
    };
  });

  protected search(event: Event) {
    this.q.set((event.target as HTMLInputElement).value);
  }
  protected balance(c: CustomerView) {
    return c.soldCents - c.paidCents;
  }
  protected detail(c: CustomerView) {
    const orders = c.orders === 1 ? '1 pedido' : `${c.orders || 'Sin'} pedidos`;
    return [orders, c.phone, c.email].filter(Boolean).join(', ');
  }
  protected restore(c: CustomerView) {
    return this.records.run('POST', `/customers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
