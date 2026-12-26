import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type CostSummary,
  type CustomerView,
  type MemberView,
  type OrderFigures,
  type Page,
  ROLE_LABELS,
  type SupplierView,
  type TeamFigure,
} from '@mowapp/shared';
import { type CostGroup, costGroups } from '../core/cost-groups';
import { Farm } from '../core/farm';
import { dayDiff, money, num, todayIso } from '../core/format';
import { amountOf, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { type Column, DataTable, whole } from '../ui/data-table';
import { State } from '../ui/state';
import { COMPANY_TABS, Tabs } from '../ui/tabs';
import { generalName } from './general-costs';
import { PageTitle } from '../shell/page-title';

const NONE = '–';
const some = (cents: number) => (cents ? money(cents) : NONE);
type Cost = Pick<CostGroup, 'name' | 'labourCents' | 'inputsCents' | 'expensesCents' | 'totalCents'> & {
  id: string;
};
interface Product {
  id: string;
  itemId: string | null;
  name: string;
  amount: string;
  customers: number;
  cents: number;
}

/** Todo lo de Empresa en una página: costes, proveedores, ventas, clientes y equipo. */
@Component({
  selector: 'mw-company-detail',
  imports: [DataTable, PageTitle, RouterLink, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center"><h1 mwTitle>Empresa</h1></header>
    <mw-tabs label="Empresa" [tabs]="tabs" />

    @if (seesCosts) {
      <section class="mb-8" aria-labelledby="detalle-costes">
        <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="detalle-costes" class="title text-lg">
            {{ farm.many() ? 'Costes por finca' : 'Costes por parcela' }}
          </h2>
          <a class="more" routerLink="/costes">Ver costes</a>
        </header>
        <div class="panel">
          @if (costs()?.items?.length === 0) {
            <mw-state class="p-5" title="Sin costes en los últimos 12 meses" />
          } @else {
            <mw-table
              file="Costes"
              caption="Costes"
              [columns]="costColumns"
              [page]="costs()"
              [paged]="false"
              [editable]="never"
              [failed]="costYear.failed()"
              (retry)="costYear.retry()"
            />
          }
        </div>
        @if (costs()?.items?.length) {
          <p class="text-ink-2 mt-2 text-sm">Últimos 12 meses.</p>
        }
      </section>

      <section class="mb-8" aria-labelledby="detalle-proveedores">
        <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="detalle-proveedores" class="title text-lg">Proveedores</h2>
          <a class="more" routerLink="/proveedores">Ver proveedores</a>
        </header>
        <div class="panel">
          @if (suppliers.hasValue() && !suppliers.value().length) {
            <mw-state class="p-5" title="Todavía no hay proveedores" />
          } @else {
            <mw-table
              file="Proveedores"
              caption="Proveedores"
              [columns]="supplierColumns"
              [page]="supplierPage()"
              [paged]="false"
              [editable]="always"
              openLabel="Ver la ficha"
              [failed]="suppliers.status() === 'error'"
              (edit)="open('/proveedores', $event.id)"
              (retry)="suppliers.reload()"
            />
          }
        </div>
      </section>
    }

    <section class="mb-8" aria-labelledby="detalle-ventas">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-ventas" class="title text-lg">Ventas por producto</h2>
        <a class="more" routerLink="/ventas">Ver ventas</a>
      </header>
      <div class="panel">
        @if (products()?.items?.length === 0) {
          <mw-state class="p-5" title="Sin ventas en los últimos 12 meses" />
        } @else {
          <mw-table
            file="Ventas por producto"
            caption="Ventas por producto"
            [columns]="productColumns"
            [page]="products()"
            [paged]="false"
            [editable]="hasItem"
            openLabel="Ver el producto"
            [failed]="orders.failed()"
            (edit)="open('/almacen/articulos', $event.itemId!)"
            (retry)="orders.retry()"
          />
        }
      </div>
      @if (products()?.items?.length) {
        <p class="text-ink-2 mt-2 text-sm">Últimos 12 meses.</p>
      }
    </section>

    <section class="mb-8" aria-labelledby="detalle-clientes">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-clientes" class="title text-lg">Clientes</h2>
        <a class="more" routerLink="/clientes">Ver clientes</a>
      </header>
      <div class="panel">
        @if (customers.hasValue() && !customers.value().length) {
          <mw-state class="p-5" title="Todavía no hay clientes" />
        } @else {
          <mw-table
            file="Clientes"
            caption="Clientes"
            [columns]="customerColumns"
            [page]="customerPage()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            [failed]="customers.status() === 'error'"
            (edit)="open('/clientes', $event.id)"
            (retry)="customers.reload()"
          />
        }
      </div>
    </section>

    @if (seesTeam) {
      <section aria-labelledby="detalle-equipo">
        <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="detalle-equipo" class="title text-lg">Equipo</h2>
          <a class="more" routerLink="/equipo">Ver equipo</a>
        </header>
        <div class="panel">
          <mw-table
            file="Equipo"
            caption="Equipo"
            [columns]="memberColumns"
            [page]="memberPage()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            [failed]="members.status() === 'error'"
            (edit)="open('/equipo', $event.id)"
            (retry)="members.reload()"
          />
        </div>
        <p class="text-ink-2 mt-2 text-sm">Horas, labores y tareas hechas de los últimos 12 meses.</p>
      </section>
    }
  `,
  styles: `
    .more {
      display: inline-flex;
      min-height: 2.75rem;
      align-items: center;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class CompanyDetailPage {
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly farm = inject(Farm);
  protected readonly tabs = COMPANY_TABS;
  protected readonly always = () => true;
  protected readonly never = () => false;
  protected readonly hasItem = (p: Product) => !!p.itemId;
  protected readonly seesCosts = this.session.can('costs.manage');
  protected readonly seesTeam = this.session.can('team.manage');

  protected readonly costYear = ranged<CostSummary>('/api/v1/costs', () =>
    this.seesCosts ? lastYear(todayIso()) : null,
  );
  protected readonly orders = ranged<OrderFigures>('/api/v1/orders/figures', () => lastYear(todayIso()));
  private readonly work = ranged<TeamFigure[]>('/api/v1/team/figures', () =>
    this.seesTeam ? lastYear(todayIso()) : null,
  );
  protected readonly suppliers = live<SupplierView[]>(() =>
    this.seesCosts ? '/api/v1/suppliers' : undefined,
  );
  protected readonly customers = live<CustomerView[]>(() => '/api/v1/customers');
  protected readonly members = live<MemberView[]>(() => (this.seesTeam ? '/api/v1/team' : undefined));
  protected readonly supplierPage = computed(() =>
    this.suppliers.hasValue() ? whole(this.suppliers.value()) : null,
  );
  protected readonly customerPage = computed(() =>
    this.customers.hasValue() ? whole(this.customers.value()) : null,
  );
  protected readonly memberPage = computed(() =>
    this.members.hasValue() ? whole(this.members.value()) : null,
  );

  /** Cada finca y, al final, los costes que no son de ninguna. */
  protected readonly costs = computed((): Page<Cost> | null => {
    const data = this.costYear.shown()?.data;
    if (!data) return null;
    return whole([
      ...costGroups(data.rows, this.farm.many() ? 'farm' : 'plot').map((g) => ({ ...g, id: g.key })),
      ...data.general.map((g) => ({
        id: g.kind,
        name: `${generalName(g.kind)} (general)`,
        labourCents: 0,
        inputsCents: 0,
        expensesCents: g.cents,
        totalCents: g.cents,
      })),
    ]);
  });
  protected readonly products = computed((): Page<Product> | null => {
    const rows = this.orders.shown()?.data.products;
    if (!rows) return null;
    return whole(
      sums(
        rows,
        (r) => r.name,
        (r) => r.cents,
      ).map(({ name, value }) => {
        const own = rows.filter((r) => r.name === name);
        return {
          id: name,
          itemId: own.find((r) => r.itemId)?.itemId ?? null,
          name,
          amount: amountOf(own) || NONE,
          customers: new Set(own.map((r) => r.customerId)).size,
          cents: value,
        };
      }),
    );
  });

  protected readonly costColumns: Column<Cost>[] = [
    { label: 'Dónde', text: (c) => c.name },
    {
      label: 'Mano de obra',
      numeric: true,
      text: (c) => some(c.labourCents),
      raw: (c) => c.labourCents / 100,
    },
    { label: 'Material', numeric: true, text: (c) => some(c.inputsCents), raw: (c) => c.inputsCents / 100 },
    { label: 'Gastos', numeric: true, text: (c) => some(c.expensesCents), raw: (c) => c.expensesCents / 100 },
    { label: 'Total', numeric: true, text: (c) => money(c.totalCents), raw: (c) => c.totalCents / 100 },
  ];
  protected readonly supplierColumns: Column<SupplierView>[] = [
    { label: 'Proveedor', text: (s) => s.name },
    { label: 'Teléfono', text: (s) => s.phone ?? NONE },
    { label: 'Compras', numeric: true, text: (s) => num(s.purchases) },
    {
      label: 'Importe comprado',
      numeric: true,
      text: (s) => some(s.boughtCents),
      raw: (s) => s.boughtCents / 100,
    },
    { label: 'Gastos', numeric: true, text: (s) => some(s.spentCents), raw: (s) => s.spentCents / 100 },
  ];
  protected readonly productColumns: Column<Product>[] = [
    { label: 'Producto', text: (p) => p.name },
    { label: 'Clientes', numeric: true, text: (p) => num(p.customers) },
    { label: 'Cantidad', numeric: true, text: (p) => p.amount },
    { label: 'Ventas', numeric: true, text: (p) => money(p.cents), raw: (p) => p.cents / 100 },
  ];
  protected readonly customerColumns: Column<CustomerView>[] = [
    { label: 'Cliente', text: (c) => c.name },
    { label: 'Teléfono', text: (c) => c.phone ?? NONE },
    { label: 'Pedidos', numeric: true, text: (c) => num(c.orders) },
    { label: 'Ventas', numeric: true, text: (c) => some(c.soldCents), raw: (c) => c.soldCents / 100 },
    { label: 'Cobrado', numeric: true, text: (c) => some(c.paidCents), raw: (c) => c.paidCents / 100 },
    { label: 'Pendiente', numeric: true, text: (c) => some(c.soldCents - c.paidCents) },
  ];
  protected readonly memberColumns: Column<MemberView>[] = [
    { label: 'Persona', text: (m) => m.name },
    { label: 'Función', text: (m) => ROLE_LABELS[m.role] + (m.active ? '' : ', de baja') },
    { label: 'Tareas pendientes', numeric: true, text: (m) => this.pending(m) },
    { label: 'Tareas hechas', numeric: true, text: (m) => this.done(m, 'tasks') },
    { label: 'Labores', numeric: true, text: (m) => this.done(m, 'activities') },
    { label: 'Horas', numeric: true, text: (m) => this.done(m, 'minutes') },
  ];

  private pending(m: MemberView) {
    const own = (this.farm.data()?.tasks ?? []).filter(
      (t) => t.assigneeId === m.userId && t.status !== 'done',
    );
    return this.farm.tasksText(own.length, own.filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length);
  }
  private done(m: MemberView, key: 'tasks' | 'activities' | 'minutes') {
    const rows = this.work.shown()?.data;
    if (!rows) return this.work.failed() ? NONE : '…';
    const total = rows.filter((r) => r.userId === m.userId).reduce((s, r) => s + r[key], 0);
    return total ? num(key === 'minutes' ? total / 60 : total, 0) : NONE;
  }
  protected open(section: string, id: string) {
    void this.router.navigate([section, id]);
  }
}
