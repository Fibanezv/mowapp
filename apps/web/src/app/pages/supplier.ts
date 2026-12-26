import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Page, PurchaseView, SupplierView } from '@mowapp/shared';
import { type Action, More } from '../ui/more';
import { longDate, money, num } from '../core/format';
import { live, Records } from '../core/records';
import { Icon } from '../ui/icon';
import { Initials } from '../ui/initials';
import { type Part, Split } from '../ui/split';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { SupplierMetrics } from '../widgets/supplier-metrics';
import { CostsEditors } from './costs-editors';
import { ExpenseList } from './expense-list';
import { SUPPLIER_PAGES } from './place-tabs';
import { PurchaseList } from './purchase-list';

/** Ficha de un proveedor: lo que se le compra, sus datos, sus compras y sus gastos. */
@Component({
  selector: 'mw-supplier',
  imports: [More, ExpenseList, Icon, Initials, PurchaseList, RouterLink, Split, State, SupplierMetrics, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/proveedores"
      ><mw-icon name="left" [size]="18" />Proveedores</a
    >
    @if (supplier(); as c) {
      <section [attr.aria-label]="'Ficha de ' + c.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-initials class="size-12 rounded-full text-lg" [name]="c.name" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ c.name }}</h1>
              <p class="text-ink-2">{{ c.archived ? 'Proveedor archivado' : 'Proveedor' }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (c.archived) {
              <button class="btn btn-primary" (click)="restore(c)">
                <mw-icon name="undo" [size]="18" />Recuperar
              </button>
            } @else {
              <button class="btn btn-edit" (click)="edit(c)">
                <mw-icon name="edit" [size]="18" />Editar
              </button>
              <button class="btn btn-primary" (click)="editors.expense(undefined, c.id)">
                <mw-icon name="plus" />Anotar gasto
              </button>
              <button class="btn btn-primary" (click)="editors.purchase(undefined, c.id)">
                <mw-icon name="plus" />Nueva compra
              </button>
              <mw-more [name]="c.name" [actions]="more(c)" />
            }
          </div>
        </header>
        <mw-tabs label="Ficha del proveedor" [tabs]="tabs()" />
        @switch (ver()) {
          @case ('compras') {
            <section class="panel" aria-label="Compras">
              @if (c.purchases) {
                <mw-purchases [filters]="filters()" />
              } @else {
                <mw-state class="p-5" title="Todavía no hay compras" />
              }
            </section>
          }
          @case ('gastos') {
            <section class="panel" aria-label="Gastos">
              <mw-expenses empty="Todavía no hay gastos" [filters]="filters()" />
            </section>
          }
          @default {
            <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
              <section class="panel p-5" aria-label="Compras y gastos en total">
                <h2 class="title">Compras y gastos</h2>
                <p class="figure mt-1 mb-5 text-4xl">{{ money(c.boughtCents + c.spentCents) }}</p>
                @if (c.boughtCents + c.spentCents) {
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
              <section class="panel p-5" aria-label="Datos del proveedor">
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
            <mw-supplier-metrics
              class="mb-4"
              fixed
              [supplierId]="c.id"
              [from]="from() ?? ''"
              [to]="to() ?? ''"
            />
            <section class="panel min-w-0" aria-labelledby="ultimas">
              <h2 id="ultimas" class="title border-line border-b">
                <a
                  class="flex min-h-14 items-center px-5 underline-offset-4 hover:underline"
                  [routerLink]="base() + '/compras'"
                  >Últimas compras</a
                >
              </h2>
              @if (c.purchases) {
                <mw-purchases brief [filters]="filters()" />
              } @else {
                <mw-state class="p-5" title="Todavía no hay compras" />
              }
            </section>
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Proveedor</h1>
      @if (resource.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir este proveedor"
          action="Reintentar"
          (act)="resource.reload()"
        />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class SupplierPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<(typeof SUPPLIER_PAGES)[number]['id']>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly resource = live<SupplierView>(() => `/api/v1/suppliers/${this.id()}`);
  private readonly last = live<Page<PurchaseView>>(
    () => `/api/v1/purchases?supplierId=${this.id()}&pageSize=1`,
  );
  private readonly pending = live<Page<PurchaseView>>(
    () => `/api/v1/purchases?supplierId=${this.id()}&status=pending&pageSize=1`,
  );
  protected readonly supplier = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly filters = computed(() => ({ supplierId: this.id() }));
  protected readonly base = computed(() => `/proveedores/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...SUPPLIER_PAGES.map((p) => ({ path: `${this.base()}/${p.id}`, label: p.label })),
  ]);
  protected readonly split = computed((): Part[] => {
    const c = this.supplier()!;
    return [
      { name: 'Compras recibidas', value: c.boughtCents, text: money(c.boughtCents) },
      { name: 'Gastos', value: c.spentCents, text: money(c.spentCents), tone: 'rest' },
    ];
  });
  protected readonly status = computed(() => {
    const c = this.supplier()!;
    const last = this.last.hasValue() ? this.last.value().items[0] : null;
    const pending = this.pending.hasValue() ? this.pending.value().total : 0;
    const rows: [string, string][] = [
      ['Compras', num(c.purchases)],
      ['Gastos', num(c.expenses)],
    ];
    if (pending) rows.push(['Por recibir', num(pending)]);
    if (last) rows.push(['Última compra', longDate(last.date)]);
    return rows;
  });
  protected readonly facts = computed(() => {
    const c = this.supplier()!;
    return [
      { label: 'NIF', value: c.taxId, href: '' },
      { label: 'Teléfono', value: c.phone, href: `tel:${c.phone?.replace(/[^\d+]/g, '')}` },
      { label: 'Correo', value: c.email, href: `mailto:${c.email}` },
      { label: 'Dirección', value: c.address, href: '' },
    ];
  });
  protected async edit(c: SupplierView) {
    if (!(await this.editors.supplier(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<SupplierView>(`/suppliers/${c.id}`).catch(() => null);
    if (!left) await this.router.navigate(['/proveedores']);
  }
  protected readonly more = (c: SupplierView): Action[] => [
    { label: 'Archivar', icon: 'archive', run: () => this.archive(c) },
  ];
  protected async archive(c: SupplierView) {
    if (await this.records.archive(`/suppliers/${c.id}`, c.name))
      await this.router.navigate(['/proveedores']);
  }
  protected restore(c: SupplierView) {
    return this.records.run('POST', `/suppliers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
