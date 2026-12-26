import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MOVEMENT_LABELS, type MovementView, type Page } from '@mowapp/shared';
import { longDate, num, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Confirm } from '../ui/confirm';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';

/** Movimientos de almacén, de todo o de un solo artículo o lote. Desde aquí se anulan. */
@Component({
  selector: 'mw-movements',
  imports: [Icon, RouterLink, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (list.status() === 'error') {
      <mw-state
        class="p-5"
        kind="error"
        title="No se han podido cargar los movimientos"
        action="Reintentar"
        (act)="list.reload()"
      />
    } @else if (!data()) {
      <mw-state class="p-5" kind="loading" />
    } @else {
      <ol [class.opacity-60]="list.isLoading()" [attr.aria-busy]="list.isLoading()" aria-label="Movimientos">
        @for (m of data()!.items; track m.id) {
          <li
            class="border-line grid grid-cols-[1fr_auto] items-center gap-x-4 border-b px-5 py-3"
            [class.sm:grid-cols-[7rem_1fr_auto_6rem]]="!brief()"
          >
            <span class="text-ink-2 text-sm tabular-nums max-sm:col-span-2" [class.col-span-2]="brief()">{{
              longDate(m.date)
            }}</span>
            <div class="min-w-0 leading-snug">
              <p class="font-medium break-words">
                @if (!itemId() && !lotId()) {
                  <a
                    class="underline-offset-4 hover:underline"
                    [routerLink]="['/almacen/articulos', m.itemId]"
                    >{{ m.item }}</a
                  >
                } @else {
                  {{ m.reason }}
                }
              </p>
              <p class="text-ink-2 text-sm break-words">{{ detail(m) }}</p>
              @if (m.lot && !lotId()) {
                <a
                  class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                  [routerLink]="['/almacen/lotes', m.lotId]"
                  >Lote {{ m.lot }}</a
                >
              }
              @if (m.orderId) {
                <a
                  class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                  [class.ml-3]="m.lot && !lotId()"
                  [routerLink]="['/ventas/pedidos', m.orderId]"
                  >Ver pedido</a
                >
              }
              @if (m.purchaseId) {
                <a
                  class="text-ink-2 inline-block py-1 text-sm underline underline-offset-4"
                  [class.ml-3]="m.lot && !lotId()"
                  [routerLink]="['/costes/compras', m.purchaseId]"
                  >Ver compra</a
                >
              }
            </div>
            <p class="text-right whitespace-nowrap tabular-nums">
              <span
                class="font-medium"
                [class]="m.reversed || m.reversal ? 'text-ink-2' : ''"
                [class.line-through]="m.reversed"
                >{{ m.delta > 0 ? '+' : '−' }}{{ quantity(abs(m.delta), m.unit) }}</span
              >
              @if (m.reversed) {
                <span class="text-ink-2 block text-sm">Anulado</span>
              }
            </p>
            <div class="text-right max-sm:col-span-2 max-sm:empty:hidden" [class.hidden]="brief()">
              @if (m.reversible && !brief()) {
                <button
                  class="btn btn-danger px-3"
                  [attr.aria-label]="'Anular ' + m.reason + ', ' + quantity(abs(m.delta), m.unit)"
                  (click)="reverse(m)"
                >
                  Anular
                </button>
              }
            </div>
          </li>
        } @empty {
          <li class="p-5">
            <mw-state
              [title]="filtered() ? 'Nada con estos filtros' : 'Todavía no hay movimientos'"
              [text]="
                filtered()
                  ? 'Prueba con otra palabra o quita algún filtro.'
                  : 'Cada entrada o salida del almacén aparecerá aquí.'
              "
            >
              @if (!filtered() && !itemId() && !lotId() && !activityId()) {
                <mw-scene name="store" />
              }
            </mw-state>
          </li>
        }
      </ol>
      @if (!brief() && data()!.total > data()!.pageSize) {
        <nav class="flex flex-wrap items-center justify-between gap-3 p-4" aria-label="Páginas">
          <p class="text-ink-2 tabular-nums" aria-live="polite">{{ range() }}</p>
          <div class="flex gap-2">
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página anterior"
              [disabled]="page() <= 1"
              (click)="page.set(page() - 1)"
            >
              <mw-icon name="left" />
            </button>
            <button
              class="btn btn-quiet btn-icon"
              aria-label="Página siguiente"
              [disabled]="page() * data()!.pageSize >= data()!.total"
              (click)="page.set(page() + 1)"
            >
              <mw-icon name="right" />
            </button>
          </div>
        </nav>
      }
    }
  `,
})
export class MovementList {
  /** Solo los últimos, sin anularlos ni pasar página. */
  readonly brief = input(false, { transform: booleanAttribute });
  readonly itemId = input<string>();
  readonly lotId = input<string>();
  /** Lo que entró de una cosecha o gastó una labor. */
  readonly activityId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly kind = input<string>();
  readonly q = input<string>();
  private readonly records = inject(Records);
  private readonly confirm = inject(Confirm);
  protected readonly longDate = longDate;
  protected readonly quantity = quantity;
  protected readonly abs = Math.abs;

  private readonly filters = computed(() => {
    const all = {
      itemId: this.itemId(),
      lotId: this.lotId(),
      activityId: this.activityId(),
      kind: this.kind(),
      q: this.q(),
      from: this.from(),
      to: this.to(),
    };
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Record<string, string>;
  });
  protected readonly filtered = computed(() => [this.kind(), this.q(), this.from(), this.to()].some(Boolean));
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly list = live<Page<MovementView>>(() => ({
    url: '/api/v1/movements',
    params: { ...this.filters(), page: this.page(), pageSize: this.brief() ? 4 : 15 },
  }));
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<MovementView> | null, Page<MovementView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  protected readonly range = computed(() => {
    const p = this.data()!;
    const from = (p.page - 1) * p.pageSize + 1;
    return `${num(from)}–${num(from + p.items.length - 1)} de ${num(p.total)}`;
  });

  protected detail(m: MovementView) {
    const label = MOVEMENT_LABELS[m.kind];
    const alone = this.itemId() || this.lotId();
    return [
      alone ? (m.reason.startsWith(label) ? '' : label) : m.reason,
      m.customer && `para ${m.customer}`,
      m.supplier && `de ${m.supplier}`,
      m.kind === 'entrada' && m.unitCost !== null && `a ${price(m.unitCost)}`,
      m.author,
    ]
      .filter(Boolean)
      .join(', ');
  }
  protected async reverse(m: MovementView) {
    const ok = await this.confirm.ask({
      title: '¿Anular este movimiento?',
      text: `${m.item}: ${quantity(Math.abs(m.delta), m.unit)} ${m.delta > 0 ? 'saldrán del' : 'volverán al'} almacén. Los dos movimientos quedarán en el historial.`,
      action: 'Anular movimiento',
    });
    if (ok) await this.records.run('POST', `/movements/${m.id}/reverse`, 'Movimiento anulado');
  }
}
