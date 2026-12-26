import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { SupplierView } from '@mowapp/shared';
import { money } from '../core/format';
import { live, Records } from '../core/records';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { COSTS_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { CostsEditors } from './costs-editors';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'mw-suppliers-page',
  imports: [Archived, Icon, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Proveedores</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="suppliers" to="/costes/proveedores" [open]="archived()" />
        <button class="btn btn-primary" (click)="editors.supplier()">
          <mw-icon name="plus" />Nuevo proveedor
        </button>
      </div>
    </header>
    <mw-tabs label="Costes" [tabs]="tabs" />
    <label class="mb-4 block max-w-xs"
      ><span class="mb-1 block text-sm font-semibold">Buscar</span>
      <input class="field" type="search" placeholder="Nombre, NIF o teléfono" (input)="search($event)" />
    </label>
    <section class="panel max-w-5xl has-[mw-scene]:max-w-none" aria-label="Proveedores">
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
                [routerLink]="['/costes/proveedores', c.id]"
              >
                <span class="min-w-0 flex-1"
                  ><span class="block font-medium break-words">{{ c.name }}</span
                  ><span class="text-ink-2 text-sm break-words">{{ detail(c) }}</span></span
                >
                @if (c.boughtCents + c.spentCents; as total) {
                  <span class="font-medium whitespace-nowrap tabular-nums">{{ money(total) }}</span>
                }
                <mw-icon class="text-ink-2" name="right" [size]="18" />
              </a>
              @if (archived()) {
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
export class SuppliersPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly editors = inject(CostsEditors);
  private readonly records = inject(Records);
  protected readonly tabs = COSTS_TABS;
  protected readonly money = money;
  protected readonly q = signal('');
  protected readonly list = live<SupplierView[]>(() => `/api/v1/suppliers?archived=${this.archived()}`);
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
      title: 'Todavía no hay proveedores',
      text: 'Añade a quien te vende para poder anotar compras.',
      first: true,
    };
  });

  protected search(event: Event) {
    this.q.set((event.target as HTMLInputElement).value);
  }
  protected detail(c: SupplierView) {
    const count = (n: number, one: string) => n && `${n} ${one}${n === 1 ? '' : 's'}`;
    return [count(c.purchases, 'compra'), count(c.expenses, 'gasto'), c.phone, c.email]
      .filter(Boolean)
      .join(', ');
  }
  protected restore(c: SupplierView) {
    return this.records.run('POST', `/suppliers/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
