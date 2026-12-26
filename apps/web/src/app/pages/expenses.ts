import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from '@mowapp/shared';
import { chosen, Filters } from '../ui/filters';
import { DateRange } from '../ui/date-range';
import { Icon } from '../ui/icon';
import { CropPicker } from '../widgets/crop';
import { PlacePicker } from '../widgets/place';
import { CostsEditors } from './costs-editors';
import { ExpenseList } from './expense-list';
import { PageTitle } from '../shell/page-title';

/** Los filtros viven en la dirección, como en los pedidos. */
@Component({
  selector: 'mw-expenses-page',
  imports: [Filters, CropPicker, DateRange, ExpenseList, Icon, PageTitle, PlacePicker, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium" routerLink="/costes"
      ><mw-icon name="left" [size]="18" />Costes</a
    >
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Gastos</h1>
      <button class="btn btn-primary" (click)="editors.expense()"><mw-icon name="plus" />Anotar gasto</button>
    </header>
    <mw-filters class="mb-4" [count]="chosen(category(), farmId(), plotId(), cropId(), from() || to())">
      <label search class="basis-64 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Concepto, proveedor o nota"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      @for (s of selects(); track s.key) {
        <label class="basis-52 max-sm:flex-1"
          ><span class="mb-1 block text-sm font-semibold">{{ s.label }}</span>
          <select class="field" (change)="pick(s.key, $event)">
            @for (o of s.options; track o.id) {
              <option [value]="o.id" [selected]="o.id === s.value">{{ o.label }}</option>
            }
          </select>
        </label>
      }
      <mw-place
        loose="Gastos generales"
        [farmId]="farmId() ?? ''"
        [plotId]="plotId() ?? ''"
        (changed)="filter({ ...$event })"
      />
      <mw-crop [cropId]="cropId() ?? ''" (changed)="filter({ cropId: $event })" />
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
      @if (active()) {
        <button class="btn btn-quiet" (click)="clear()">Quitar filtros</button>
      }
    </mw-filters>
    <mw-expenses class="panel" [filters]="filters()" />
  `,
})
export class ExpensesPage {
  protected readonly chosen = chosen;
  readonly q = input<string>();
  readonly category = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly cropId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly editors = inject(CostsEditors);
  private readonly router = inject(Router);
  protected readonly selects = computed(() => [
    {
      key: 'category',
      label: 'Tipo de gasto',
      value: this.category() ?? '',
      options: [
        { id: '', label: 'Todos' },
        ...EXPENSE_CATEGORIES.map((id) => ({ id: id as string, label: EXPENSE_CATEGORY_LABELS[id] })),
      ],
    },
  ]);
  protected readonly filters = computed(() => {
    const all = {
      q: this.q(),
      category: this.category(),
      farmId: this.farmId(),
      plotId: this.plotId(),
      cropId: this.cropId(),
      from: this.from(),
      to: this.to(),
    };
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Record<string, string>;
  });
  protected readonly active = computed(() => Object.keys(this.filters()).length > 0);

  private timer?: ReturnType<typeof setTimeout>;
  protected search(event: Event) {
    const q = this.value(event).trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected value(event: Event) {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
  protected pick(key: string, event: Event) {
    this.filter({ [key]: this.value(event) });
  }
  protected filter(change: Record<string, string>, replaceUrl = false) {
    const queryParams = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl });
  }
  protected clear() {
    void this.router.navigate([], { queryParams: {} });
  }
}
