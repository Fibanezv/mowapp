import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { type Page, PURCHASE_STATUS_LABELS, type PurchaseView } from '@mowapp/shared';
import { PURCHASE_TONES } from '../ui/tag';
import { everything } from '../core/sheet';
import { longDate, money } from '../core/format';
import { live, Records } from '../core/records';
import { type Column, DataTable } from '../ui/data-table';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';

/** Compras de todos los proveedores o de uno solo. */
@Component({
  selector: 'mw-purchases',
  imports: [DataTable, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (first()) {
      <mw-state
        class="p-5"
        title="Todavía no hay compras"
        text="Al recibir una, sus artículos entran en el almacén con lo que han costado."
      >
        <mw-scene name="store" />
      </mw-state>
    } @else {
      <mw-table
        [file]="brief() ? '' : 'Compras'"
        [every]="every"
        caption="Compras"
        openLabel="Ver compra"
        [columns]="columns()"
        [page]="data()"
        [sort]="sort()"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="always"
        [paged]="!brief()"
        [compact]="brief()"
        (edit)="open($event)"
        (sortChange)="order($event)"
        (go)="page.set($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class PurchaseList {
  /** Los que admite la API: búsqueda, estado, proveedor y fechas. */
  readonly filters = input.required<Record<string, string>>();
  /** Solo las últimas, en pocas columnas y sin páginas. */
  readonly brief = input(false, { transform: booleanAttribute });
  private readonly router = inject(Router);
  protected readonly always = () => true;
  protected readonly sort = signal('-date');
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly columns = computed(() => {
    const oneSupplier = !!this.filters()['supplierId'];
    const list: Column<PurchaseView>[] = oneSupplier
      ? [{ label: 'Compra', text: (p) => p.reference ?? 'Sin factura ni albarán' }]
      : [
          { label: 'Proveedor', text: (p) => p.supplier },
          { label: 'Factura o albarán', text: (p) => p.reference ?? '–' },
        ];
    if (this.brief())
      return [
        list[0]!,
        { label: 'Fecha', whole: true, text: (p) => longDate(p.date) },
        {
          label: 'Estado',
          whole: true,
          text: (p) => PURCHASE_STATUS_LABELS[p.status],
          tag: (p) => PURCHASE_TONES[p.status],
        },
        { label: 'Total', numeric: true, text: (p) => money(p.totalCents) },
      ] satisfies Column<PurchaseView>[];
    return [
      ...list,
      { label: 'Fecha', sort: 'date', text: (p) => longDate(p.date) },
      {
        label: 'Estado',
        text: (p) => PURCHASE_STATUS_LABELS[p.status],
        tag: (p) => PURCHASE_TONES[p.status],
      },
      {
        label: 'Total',
        sort: 'total',
        numeric: true,
        text: (p) => money(p.totalCents),
        raw: (p) => p.totalCents / 100,
      },
    ] satisfies Column<PurchaseView>[];
  });
  protected readonly list = live<Page<PurchaseView>>(() => ({
    url: '/api/v1/purchases',
    params: {
      ...this.filters(),
      sort: this.sort(),
      page: this.page(),
      ...(this.brief() && { pageSize: 5 }),
    },
  }));
  private readonly records = inject(Records);
  protected readonly every = () =>
    everything<PurchaseView>(this.records, '/purchases', { ...this.filters(), sort: this.sort() });
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<PurchaseView> | null, Page<PurchaseView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  /** Ni una compra, sin contar filtros. */
  readonly first = computed(() => this.data()?.total === 0 && !Object.keys(this.filters()).length);

  protected order(sort: string) {
    this.sort.set(sort);
    this.page.set(1);
  }
  protected open(p: PurchaseView) {
    void this.router.navigate(['/costes/compras', p.id]);
  }
}
