import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CustomerView, SupplierView } from '@mowapp/shared';
import { money, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CUSTOMER_TABS, SUPPLIER_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { CostsEditors } from './costs-editors';
import { SalesEditors } from './sales-editors';
import { PageTitle } from '../shell/page-title';

type Party = CustomerView | SupplierView;
const isCustomer = (p: Party): p is CustomerView => 'soldCents' in p;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Cada cliente o cada proveedor con sus datos y sus cifras, según la ruta. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-parties',
  imports: [Archived, Icon, Initials, PageTitle, RouterLink, Scene, State, Tabs],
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
        <ul class="grid gap-4 xl:grid-cols-2">
          @for (r of rows(); track r.party.id) {
            <li class="panel flex min-w-0 flex-col p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <mw-initials class="size-11 rounded-full" [name]="r.party.name" />
                <div class="min-w-0 flex-1">
                  <h2 class="title min-w-0 text-lg">
                    <a
                      class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                      [routerLink]="[text().path, r.party.id]"
                      ><span class="min-w-0 break-words">{{ r.party.name }}</span
                      ><mw-icon class="shrink-0" name="right" [size]="18"
                    /></a>
                  </h2>
                  <p class="text-ink-2 flex flex-wrap gap-x-4 text-sm">
                    @for (c of r.contact; track c.text) {
                      @if (c.href) {
                        <a class="break-all underline underline-offset-4" [href]="c.href">{{ c.text }}</a>
                      } @else {
                        <span class="break-words">{{ c.text }}</span>
                      }
                    } @empty {
                      <span>Sin datos de contacto</span>
                    }
                  </p>
                </div>
              </div>
              <dl class="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                @for (f of r.facts; track f.label) {
                  <div>
                    <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                    <dd class="font-medium whitespace-nowrap tabular-nums">{{ f.text }}</dd>
                  </div>
                }
              </dl>
              @if (canEdit()) {
                <div class="mt-auto flex flex-wrap gap-2">
                  @if (archived()) {
                    <button
                      class="btn btn-quiet"
                      [attr.aria-label]="'Recuperar ' + r.party.name"
                      (click)="restore(r.party)"
                    >
                      <mw-icon name="undo" [size]="18" />Recuperar
                    </button>
                  } @else {
                    <button
                      class="btn btn-primary"
                      [attr.aria-label]="text().next + ' de ' + r.party.name"
                      (click)="start(r.party)"
                    >
                      <mw-icon name="plus" [size]="18" />{{ text().next }}
                    </button>
                    <button
                      class="btn btn-edit"
                      [attr.aria-label]="'Editar ' + r.party.name"
                      (click)="edit(r.party)"
                    >
                      <mw-icon name="edit" [size]="18" />Editar
                    </button>
                    <button
                      class="btn btn-archive"
                      [attr.aria-label]="'Archivar ' + r.party.name"
                      (click)="archive(r.party)"
                    >
                      <mw-icon name="archive" [size]="18" />Archivar
                    </button>
                  }
                </div>
              }
            </li>
          } @empty {
            <li class="panel p-5 xl:col-span-2">
              <mw-state [title]="empty().title" [text]="empty().text">
                @if (empty().first) {
                  <mw-scene [name]="group() === 'customers' ? 'customers' : 'store'" />
                }
              </mw-state>
            </li>
          }
        </ul>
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
    return this.all()
      .filter(
        (p) =>
          (this.mostrar() !== 'pendiente' || this.owes(p)) &&
          words.every((w) => plain(`${p.name} ${p.taxId ?? ''} ${p.phone ?? ''}`).includes(w)),
      )
      .map((party) => ({
        party,
        contact: [
          ...(party.phone ? [{ text: party.phone, href: phoneLink(party.phone) }] : []),
          ...(party.email ? [{ text: party.email, href: `mailto:${party.email}` }] : []),
          ...(party.address ? [{ text: party.address, href: '' }] : []),
        ],
        facts: this.facts(party),
      }));
  });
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

  private facts(p: Party) {
    if (!isCustomer(p))
      return [
        { label: 'Compras', text: num(p.purchases) },
        { label: 'Importe comprado', text: money(p.boughtCents) },
        { label: 'Gastos', text: num(p.expenses) },
        { label: 'Importe de gastos', text: money(p.spentCents) },
      ];
    const left = p.soldCents - p.paidCents;
    return [
      { label: 'Pedidos', text: num(p.orders) },
      { label: 'Ventas', text: money(p.soldCents) },
      { label: 'Cobrado', text: money(p.paidCents) },
      { label: left < 0 ? 'A devolver' : 'Pendiente', text: money(Math.abs(left)) },
    ];
  }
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
