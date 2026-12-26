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
import { EXPENSE_CATEGORY_LABELS, type ExpenseView, type Page } from '@mowapp/shared';
import { everything } from '../core/sheet';
import { longDate, money } from '../core/format';
import { live, Records } from '../core/records';
import { type Column, DataTable } from '../ui/data-table';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CostsEditors } from './costs-editors';

/** Gastos, todos o de un solo proveedor. Al abrir uno se corrige o se borra. */
@Component({
  selector: 'mw-expenses',
  imports: [DataTable, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (first()) {
      <mw-state
        class="p-5"
        title="Todavía no hay gastos"
        text="Anota aquí lo que pagas y no pasa por el almacén: maquinaria, agua, seguros o trabajos contratados."
        ><mw-scene name="orders"
      /></mw-state>
    } @else {
      <mw-table
        [file]="brief() ? '' : 'Gastos'"
        [every]="every"
        caption="Gastos"
        [columns]="columns()"
        [page]="data()"
        [sort]="sort()"
        [busy]="list.isLoading()"
        [failed]="list.status() === 'error'"
        [editable]="canEdit"
        [empty]="empty()"
        [paged]="!brief()"
        [compact]="brief()"
        (edit)="editors.expense($event)"
        (sortChange)="order($event)"
        (go)="page.set($event)"
        (retry)="list.reload()"
      />
    }
  `,
})
export class ExpenseList {
  /** Los que admite la API: búsqueda, tipo, parcela, proveedor y fechas. */
  readonly filters = input.required<Record<string, string>>();
  /** Qué decir si no hay ninguno; vacío, que se quiten filtros. */
  readonly empty = input('');
  /** Solo los últimos, en pocas columnas y sin páginas. */
  readonly brief = input(false, { transform: booleanAttribute });
  protected readonly editors = inject(CostsEditors);
  protected readonly canEdit = (e: ExpenseView) => !e.locked;
  protected readonly sort = signal('-date');
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  protected readonly columns = computed(() => {
    if (this.brief())
      return [
        { label: 'Gasto', text: (e) => e.concept ?? EXPENSE_CATEGORY_LABELS[e.category] },
        { label: 'Fecha', whole: true, text: (e) => longDate(e.date) },
        { label: 'Parcela', text: (e) => e.plotName ?? 'General' },
        { label: 'Importe', numeric: true, text: (e) => money(e.amountCents) },
      ] satisfies Column<ExpenseView>[];
    const list: Column<ExpenseView>[] = [
      { label: 'Gasto', text: (e) => e.concept ?? EXPENSE_CATEGORY_LABELS[e.category] },
      { label: 'Tipo', text: (e) => EXPENSE_CATEGORY_LABELS[e.category] },
      { label: 'Fecha', sort: 'date', text: (e) => longDate(e.date) },
      { label: 'Parcela', text: (e) => [e.plotName ?? 'General', e.crop].filter(Boolean).join(', ') },
    ];
    if (!this.filters()['supplierId']) list.push({ label: 'Proveedor', text: (e) => e.supplier ?? '–' });
    list.push({
      label: 'Importe',
      sort: 'amount',
      numeric: true,
      text: (e) => money(e.amountCents),
      raw: (e) => e.amountCents / 100,
    });
    return list;
  });
  protected readonly list = live<Page<ExpenseView>>(() => ({
    url: '/api/v1/expenses',
    params: {
      ...this.filters(),
      sort: this.sort(),
      page: this.page(),
      ...(this.brief() && { pageSize: 5 }),
    },
  }));
  private readonly records = inject(Records);
  protected readonly every = () =>
    everything<ExpenseView>(this.records, '/expenses', { ...this.filters(), sort: this.sort() });
  /** Mantiene la página anterior a la vista mientras llega la siguiente. */
  protected readonly data = linkedSignal<Page<ExpenseView> | null, Page<ExpenseView> | null>({
    source: computed(() => (this.list.hasValue() ? this.list.value() : null)),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  /** Ni un gasto, sin contar filtros. */
  readonly first = computed(() => this.data()?.total === 0 && !Object.keys(this.filters()).length);

  protected order(sort: string) {
    this.sort.set(sort);
    this.page.set(1);
  }
}
