import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { SupplierView } from '@mowapp/shared';
import { money } from '../core/format';
import { live, Records } from '../core/records';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { CostsEditors } from './costs-editors';
import { ExpenseList } from './expense-list';
import { PurchaseList } from './purchase-list';

/** Ficha de un proveedor: sus datos, sus compras y sus gastos. */
@Component({
  selector: 'mw-supplier',
  imports: [ExpenseList, Icon, PurchaseList, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-6xl' },
  template: `
    <a
      class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/costes/proveedores"
      ><mw-icon name="left" [size]="18" />Proveedores</a
    >
    @if (supplier(); as c) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 class="title text-2xl break-words">{{ c.name }}</h1>
        <div class="flex flex-wrap gap-2">
          @if (c.archived) {
            <button class="btn btn-primary" (click)="restore(c)">Recuperar</button>
          } @else {
            <button class="btn btn-quiet" (click)="edit(c)">Editar</button>
            <button class="btn btn-quiet" (click)="archive(c)">Archivar</button>
            <button class="btn btn-quiet" (click)="editors.expense(undefined, c.id)">
              <mw-icon name="plus" />Anotar gasto
            </button>
            <button class="btn btn-primary" (click)="editors.purchase(undefined, c.id)">
              <mw-icon name="plus" />Nueva compra
            </button>
          }
        </div>
      </header>
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <section class="panel p-5" aria-label="Importe y datos">
          <p class="text-ink-2 text-sm">Compras y gastos</p>
          <p class="figure text-3xl">{{ money(c.boughtCents + c.spentCents) }}</p>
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
        <div class="grid min-w-0 gap-4">
          <section class="panel" aria-labelledby="compras">
            <h2 id="compras" class="title border-line border-b px-5 py-4">Compras</h2>
            @if (c.purchases) {
              <mw-purchases [filters]="filters()" />
            } @else {
              <mw-state class="p-5" title="Todavía no hay compras" />
            }
          </section>
          @if (c.expenses) {
            <section class="panel" aria-labelledby="gastos">
              <h2 id="gastos" class="title border-line border-b px-5 py-4">Gastos</h2>
              <mw-expenses [filters]="filters()" />
            </section>
          }
        </div>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Proveedor</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir este proveedor"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Proveedor</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class SupplierPage {
  readonly id = input.required<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly resource = live<SupplierView>(() => `/api/v1/suppliers/${this.id()}`);
  protected readonly supplier = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly filters = computed(() => ({ supplierId: this.id() }));
  protected readonly facts = computed(() => {
    const c = this.supplier();
    if (!c) return [];
    const rows: { label: string; value: string | null; href?: string }[] = [
      { label: 'Compras recibidas', value: money(c.boughtCents) },
      { label: 'Gastos', value: money(c.spentCents) },
      { label: 'NIF', value: c.taxId },
      { label: 'Teléfono', value: c.phone, href: `tel:${c.phone?.replace(/[^\d+]/g, '')}` },
      { label: 'Correo', value: c.email, href: `mailto:${c.email}` },
      { label: 'Dirección', value: c.address },
    ];
    return rows.filter((r) => r.value);
  });

  protected async edit(c: SupplierView) {
    if (!(await this.editors.supplier(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<SupplierView>(`/suppliers/${c.id}`).catch(() => null);
    if (!left) await this.router.navigate(['/costes/proveedores']);
  }
  protected async archive(c: SupplierView) {
    if (await this.records.archive(`/suppliers/${c.id}`, c.name))
      await this.router.navigate(['/costes/proveedores']);
  }
  protected restore(c: SupplierView) {
    return this.records.run('POST', `/suppliers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
