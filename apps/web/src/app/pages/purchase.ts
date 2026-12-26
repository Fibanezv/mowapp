import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type Page,
  PURCHASE_STATUS_LABELS,
  type PurchaseDetail,
  type PurchaseLineView,
  type PurchaseView,
  type SupplierView,
} from '@mowapp/shared';
import { longDate, money, num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Confirm } from '../ui/confirm';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { type Step, Steps } from '../ui/steps';
import { Contact } from '../widgets/contact';
import { CostsEditors } from './costs-editors';

/** Ficha de una compra. Recibirla mete sus artículos en el almacén. */
@Component({
  selector: 'mw-purchase',
  imports: [Contact, Icon, RouterLink, State, Steps],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/costes/compras"
      ><mw-icon name="left" [size]="18" />Compras</a
    >
    @if (purchase(); as p) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="title text-2xl break-words">{{ title(p) }}</h1>
          <a class="break-words underline underline-offset-4" [routerLink]="['/proveedores', p.supplierId]">{{
            p.supplier
          }}</a>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (p.status === 'pending') {
            <button class="btn btn-danger" (click)="remove(p)">
              <mw-icon name="trash" [size]="18" />Eliminar
            </button>
            <button class="btn btn-edit" (click)="editors.purchase(p)">
              <mw-icon name="edit" [size]="18" />Editar
            </button>
            <button class="btn btn-primary" (click)="editors.receive(p)">Recibir</button>
          } @else {
            <button class="btn btn-quiet" (click)="undo(p)">
              <mw-icon name="undo" [size]="18" />Deshacer recepción
            </button>
            <button class="btn btn-edit" (click)="editors.correct(p)">
              <mw-icon name="edit" [size]="18" />Editar
            </button>
          }
        </div>
      </header>
      <mw-steps class="panel mb-4 px-5 py-4" [steps]="steps()" />
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div class="contents min-w-0 gap-4 lg:grid">
          <section class="panel p-5" aria-label="Situación">
            <p class="text-ink-2 text-sm">Total</p>
            <p class="figure text-3xl">{{ money(p.totalCents) }}</p>
            <p class="text-ink-2 mt-1">
              {{
                p.status === 'pending'
                  ? 'Todavía no ha entrado en el almacén.'
                  : 'Los artículos ya están en el almacén.'
              }}
            </p>
            <dl class="mt-4 text-sm">
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f[0] }}</dt>
                  <dd class="min-w-0 text-right font-medium break-words">{{ f[1] }}</dd>
                </div>
              }
            </dl>
            @if (p.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ p.notes }}</p>
            }
          </section>
          @if (supplier(); as s) {
            <mw-contact
              class="max-lg:order-last"
              title="Proveedor"
              [party]="s"
              [link]="['/proveedores', s.id]"
              othersTitle="Otras compras"
              [others]="others()"
            />
          }
        </div>
        <section class="panel min-w-0" aria-labelledby="articulos">
          <h2 id="articulos" class="title border-line border-b px-5 py-4">Artículos</h2>
          <ul>
            @for (l of p.lines; track l.id) {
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
                  <p class="text-ink-2 text-sm">{{ amount(l) }} a {{ price(l.unitPrice) }}</p>
                  @if (l.lotId) {
                    <a
                      class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                      [routerLink]="['/almacen/lotes', l.lotId]"
                      >Lote {{ l.lotCode }}</a
                    >
                  } @else if (l.lotCode) {
                    <p class="text-ink-2 text-sm">Lote {{ l.lotCode }}</p>
                  }
                </div>
                <p class="font-medium whitespace-nowrap tabular-nums">{{ money(l.totalCents) }}</p>
              </li>
            }
          </ul>
        </section>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Compra</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir esta compra"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Compra</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class PurchasePage {
  readonly id = input.required<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly records = inject(Records);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  protected readonly money = money;
  protected readonly price = price;
  protected readonly resource = live<PurchaseDetail>(() => `/api/v1/purchases/${this.id()}`);
  protected readonly purchase = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly steps = computed((): Step[] => {
    const p = this.purchase()!;
    return [
      { label: 'Pedida', note: longDate(p.date), done: true },
      {
        label: 'Recibida',
        note: p.receivedAt ? longDate(p.receivedAt) : 'Al recibirla entra en el almacén',
        done: p.status === 'received',
      },
    ];
  });
  private readonly party = live<SupplierView>(() => {
    const id = this.purchase()?.supplierId;
    return id ? `/api/v1/suppliers/${id}` : undefined;
  });
  protected readonly supplier = computed(() => (this.party.hasValue() ? this.party.value() : null));
  private readonly history = live<Page<PurchaseView>>(() => {
    const supplierId = this.purchase()?.supplierId;
    return supplierId ? { url: '/api/v1/purchases', params: { supplierId, pageSize: 5 } } : undefined;
  });
  protected readonly others = computed(() =>
    (this.history.hasValue() ? this.history.value().items : [])
      .filter((p) => p.id !== this.id())
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        link: ['/costes/compras', p.id],
        name: p.reference ?? 'Sin factura ni albarán',
        detail: `${longDate(p.date)}, ${PURCHASE_STATUS_LABELS[p.status].toLowerCase()}`,
        total: money(p.totalCents),
      })),
  );
  protected readonly facts = computed(() => {
    const p = this.purchase();
    if (!p) return [];
    const rows: [string, string | null][] = [
      ['Estado', PURCHASE_STATUS_LABELS[p.status]],
      ['Fecha', longDate(p.date)],
      ['Factura o albarán', p.reference],
      ['Entró en el almacén', p.receivedAt && longDate(p.receivedAt)],
      ['Anotada por', p.author],
    ];
    return rows.filter(([, value]) => value);
  });

  protected title(p: PurchaseDetail) {
    return p.reference ? `Compra ${p.reference}` : `Compra del ${longDate(p.date)}`;
  }
  protected amount(l: PurchaseLineView) {
    return l.unit ? quantity(l.quantity, l.unit) : num(l.quantity, 3);
  }
  protected async remove(p: PurchaseDetail) {
    if (await this.records.remove(`/purchases/${p.id}`, `esta compra a ${p.supplier}`))
      await this.router.navigate(['/costes/compras']);
  }
  protected async undo(p: PurchaseDetail) {
    const ok = await this.confirm.ask({
      title: '¿Deshacer la recepción?',
      text: 'Los artículos salen del almacén y la compra vuelve a estar por recibir.',
      action: 'Deshacer recepción',
    });
    if (ok) await this.records.run('POST', `/purchases/${p.id}/undo-receipt`, 'Recepción deshecha');
  }
}
