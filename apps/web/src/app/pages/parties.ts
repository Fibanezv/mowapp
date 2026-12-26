import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { CustomerView, SupplierView } from '@mowapp/shared';
import { money, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { type Column, DataTable, whole } from '../ui/data-table';
import { Icon } from '../ui/icon';
import type { Action } from '../ui/more';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CUSTOMER_TABS, SUPPLIER_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { CostsEditors } from './costs-editors';
import { SalesEditors } from './sales-editors';
import { PageTitle } from '../shell/page-title';

type Party = CustomerView | SupplierView;
const isCustomer = (p: Party): p is CustomerView => 'soldCents' in p;
const count = <T>(label: string, of: (row: T) => number): Column<T> => ({
  label,
  numeric: true,
  text: (row) => num(of(row)),
  raw: of,
});
const amount = <T>(label: string, of: (row: T) => number): Column<T> => ({
  label,
  numeric: true,
  text: (row) => (of(row) ? money(of(row)) : '–'),
  raw: (row) => of(row) / 100,
});
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Cada cliente o cada proveedor con sus datos y sus cifras, según la ruta. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-parties',
  imports: [Archived, DataTable, Icon, PageTitle, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>{{ text().title }}</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived [path]="group()" [to]="text().path + '/detalle'" [open]="archived()" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="edit()"><mw-icon name="plus" />{{ text().add }}</button>
        }
      </div>
    </header>
    <mw-tabs [label]="text().title" [tabs]="text().tabs" />
    @if (all().length) {
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <label class="basis-64 max-sm:w-full max-sm:basis-full"
          ><span class="mb-1 block text-sm font-semibold">Buscar</span>
          <input class="field" type="search" placeholder="Nombre, NIF o teléfono" (input)="search($event)" />
        </label>
        @if (group() === 'customers' && !archived()) {
          <div class="flex flex-wrap gap-1" role="group" aria-label="Mostrar">
            @for (f of filters(); track f.id) {
              <button
                class="rounded-plot min-h-11 px-3 font-medium"
                [class]="(mostrar() ?? '') === f.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
                [attr.aria-pressed]="(mostrar() ?? '') === f.id"
                (click)="show(f.id)"
              >
                {{ f.label }}
              </button>
            }
          </div>
        }
      </div>
    }
    <section [attr.aria-label]="'Fichas de ' + text().title.toLowerCase()">
      @if (list.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido cargar la lista"
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else {
        @if (rows().length) {
          <mw-table
            class="panel"
            [caption]="text().title"
            [file]="text().title"
            [columns]="columns()"
            [page]="page()"
            [paged]="false"
            [link]="to"
            [actions]="canEdit() ? actions : null"
          />
        } @else {
          <mw-state class="panel p-5" [title]="empty().title" [text]="empty().text">
            @if (empty().first) {
              <mw-scene [name]="group() === 'customers' ? 'customers' : 'store'" />
            }
          </mw-state>
        }
      }
    </section>
  `,
})
export class PartiesPage {
  /** La fija la ruta. */
  readonly group = input<'customers' | 'suppliers'>('customers');
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  /** `pendiente`: solo los clientes que deben algo. */
  readonly mostrar = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  private readonly sales = inject(SalesEditors);
  private readonly costs = inject(CostsEditors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly q = signal('');
  protected readonly canEdit = computed(() =>
    this.session.can(this.group() === 'customers' ? 'sales.manage' : 'costs.manage'),
  );
  protected readonly list = live<Party[]>(() => `/api/v1/${this.group()}?archived=${this.archived()}`);
  protected readonly text = computed(() =>
    this.group() === 'customers'
      ? {
          title: 'Clientes',
          path: '/clientes',
          tabs: CUSTOMER_TABS,
          add: 'Nuevo cliente',
          next: 'Nuevo pedido',
        }
      : {
          title: 'Proveedores',
          path: '/proveedores',
          tabs: SUPPLIER_TABS,
          add: 'Nuevo proveedor',
          next: 'Nueva compra',
        },
  );
  protected readonly all = computed(() => (this.list.hasValue() ? this.list.value() : []));
  private readonly owes = (p: Party) => isCustomer(p) && p.soldCents !== p.paidCents;
  protected readonly filters = computed(() => [
    { id: '', label: 'Todos' },
    { id: 'pendiente', label: `Con saldo pendiente (${num(this.all().filter(this.owes).length)})` },
  ]);
  protected readonly rows = computed(() => {
    const words = plain(this.q()).split(/\s+/).filter(Boolean);
    return this.all().filter(
      (p) =>
        (this.mostrar() !== 'pendiente' || this.owes(p)) &&
        words.every((w) => plain(`${p.name} ${p.taxId ?? ''} ${p.phone ?? ''}`).includes(w)),
    );
  });
  protected readonly page = computed(() => whole(this.rows()));
  protected readonly columns = computed((): Column<Party>[] => [
    { label: this.group() === 'customers' ? 'Cliente' : 'Proveedor', text: (p) => p.name },
    { label: 'Teléfono', whole: true, text: (p) => p.phone ?? '–' },
    { label: 'Correo', spare: true, text: (p) => p.email ?? '–' },
    ...(this.rows().some((p) => p.address)
      ? [{ label: 'Dirección', spare: true, text: (p: Party) => p.address ?? '–' }]
      : []),
    ...((this.group() === 'customers'
      ? [
          count('Pedidos', (p: CustomerView) => p.orders),
          amount('Ventas', (p: CustomerView) => p.soldCents),
          amount('Cobrado', (p: CustomerView) => p.paidCents),
          { ...amount('Pendiente', (p: CustomerView) => p.soldCents - p.paidCents), main: true },
        ]
      : [
          count('Compras', (p: SupplierView) => p.purchases),
          { ...amount('Importe comprado', (p: SupplierView) => p.boughtCents), main: true },
          amount('Gastos', (p: SupplierView) => p.spentCents),
        ]) as Column<Party>[]),
  ]);
  protected readonly actions = (p: Party): Action[] =>
    this.archived()
      ? [{ label: 'Recuperar', icon: 'undo', run: () => this.restore(p) }]
      : [
          { label: this.text().next, icon: 'plus', run: () => this.start(p) },
          ...(p.phone
            ? [{ label: 'Llamar', icon: 'phone' as const, run: () => (location.href = phoneLink(p.phone!)) }]
            : []),
          { label: 'Editar', icon: 'edit', run: () => this.edit(p) },
          { label: 'Archivar', icon: 'archive', run: () => this.archive(p) },
        ];
  protected readonly to = (p: Party) => [this.text().path, p.id];
  protected readonly empty = computed(() => {
    if (this.q() || this.mostrar())
      return {
        title: 'Nada con estos filtros',
        text: 'Prueba con otra palabra o quita algún filtro.',
        first: false,
      };
    if (this.archived()) return { title: 'No hay nadie archivado', text: '', first: false };
    return this.group() === 'customers'
      ? {
          title: 'Todavía no hay clientes',
          text: 'Añade a quien compra para poder hacer pedidos.',
          first: true,
        }
      : {
          title: 'Todavía no hay proveedores',
          text: 'Añade a quien te vende para poder anotar compras.',
          first: true,
        };
  });

  protected search(event: Event) {
    this.q.set((event.target as HTMLInputElement).value);
  }
  protected show(id: string) {
    void this.router.navigate([], {
      queryParams: { mostrar: id || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  protected edit(p?: Party) {
    return this.group() === 'customers'
      ? this.sales.customer(p as CustomerView | undefined)
      : this.costs.supplier(p as SupplierView | undefined);
  }
  protected start(p: Party) {
    return isCustomer(p) ? this.sales.order(undefined, p.id) : this.costs.purchase(undefined, p.id);
  }
  protected archive(p: Party) {
    return this.records.archive(`/${this.group()}/${p.id}`, p.name);
  }
  protected restore(p: Party) {
    return this.records.run('POST', `/${this.group()}/${p.id}/restore`, `Recuperado: ${p.name}`);
  }
}
