import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MOVEMENT_LABELS, type MovementView, type Page } from '@mowapp/shared';
import { longDate, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Confirm } from '../ui/confirm';
import { type Column, DataTable } from '../ui/data-table';
import type { Action } from '../ui/more';
import { everything } from '../core/sheet';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';

/** Movimientos de almacén, de todo o de un solo artículo o lote. Desde aquí se anulan. */
@Component({
  selector: 'mw-movements',
  imports: [DataTable, RouterLink, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (!brief() && (data()?.total || filtered())) {
      <mw-table
        caption="Movimientos"
        file="Movimientos"
        openLabel="Ver el artículo"
        [columns]="columns()"
        [page]="data()"
        [every]="every"
        [actions]="actions"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="opens"
        (edit)="go('/almacen/articulos', $event.itemId)"
        (go)="page.set($event)"
        (retry)="list.reload()"
      />
    } @else if (list.status() === 'error') {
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
          <li class="border-line grid grid-cols-[1fr_auto] items-center gap-x-4 border-b px-5 py-3">
            <span class="text-ink-2 text-sm tabular-nums col-span-2">{{ longDate(m.date) }}</span>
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
  private readonly router = inject(Router);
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

  protected readonly opens = () => !this.itemId() && !this.lotId();
  protected readonly columns = computed((): Column<MovementView>[] => [
    ...(this.itemId() || this.lotId() ? [] : [{ label: 'Artículo', text: (m: MovementView) => m.item }]),
    { label: 'Movimiento', text: (m) => this.story(m) },
    ...(this.lotId() ? [] : [{ label: 'Lote', text: (m: MovementView) => m.lot ?? '–' }]),
    { label: 'Fecha', whole: true, text: (m) => longDate(m.date), raw: (m) => m.date },
    ...(this.data()?.items.some((m) => m.reversed)
      ? [
          {
            label: 'Estado',
            text: (m: MovementView) => (m.reversed ? 'Anulado' : ''),
            tag: (m: MovementView) => (m.reversed ? ('off' as const) : null),
          },
        ]
      : []),
    {
      label: 'Cantidad',
      numeric: true,
      text: (m) => `${m.delta > 0 ? '+' : '−'}${quantity(Math.abs(m.delta), m.unit)}`,
      raw: (m) => m.delta,
    },
  ]);
  protected readonly every = () =>
    everything<MovementView>(this.records, '/movements', { ...this.filters() });
  protected readonly actions = (m: MovementView): Action[] => [
    ...(m.lotId && !this.lotId()
      ? [{ label: 'Ver el lote', icon: 'product' as const, run: () => this.go('/almacen/lotes', m.lotId!) }]
      : []),
    ...(m.orderId
      ? [
          {
            label: 'Ver el pedido',
            icon: 'orders' as const,
            run: () => this.go('/ventas/pedidos', m.orderId!),
          },
        ]
      : []),
    ...(m.purchaseId
      ? [
          {
            label: 'Ver la compra',
            icon: 'truck' as const,
            run: () => this.go('/costes/compras', m.purchaseId!),
          },
        ]
      : []),
    ...(m.reversible ? [{ label: 'Anular', icon: 'undo' as const, run: () => this.reverse(m) }] : []),
  ];
  protected go(path: string, id: string) {
    void this.router.navigate([path, id]);
  }

  /** En una sola frase, para la tabla: el motivo va siempre. */
  private story(m: MovementView) {
    const alone = this.itemId() || this.lotId();
    return [alone && m.reason, this.detail(m)].filter(Boolean).join(', ');
  }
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
