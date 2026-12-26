import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { type ItemView, MOVEMENT_KINDS, MOVEMENT_LABELS } from '@mowapp/shared';
import { chosen, Filters } from '../ui/filters';
import { live } from '../core/records';
import { Session } from '../core/session';
import { DateRange } from '../ui/date-range';
import { Icon } from '../ui/icon';
import { STOCK_TABS, Tabs } from '../ui/tabs';
import { Editors } from './editors';
import { MovementList } from './movement-list';
import { PageTitle } from '../shell/page-title';

/** Los filtros viven en la dirección, como en las labores. */
@Component({
  selector: 'mw-movements-page',
  imports: [Filters, DateRange, Icon, MovementList, PageTitle, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Almacén</h1>
      @if (session.can('stock.manage')) {
        <button class="btn btn-primary" (click)="editors.movement()">
          <mw-icon name="plus" />Anotar movimiento
        </button>
      }
    </header>
    <mw-tabs label="Almacén" [tabs]="tabs" />
    <mw-filters class="mb-4" [count]="chosen(kind(), itemId(), from() || to())">
      <label search class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Artículo, lote o motivo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
      <label class="basis-56 max-sm:w-full max-sm:basis-full"
        ><span class="mb-1 block text-sm font-semibold">Artículo</span>
        <select class="field" (change)="pick($event)">
          <option value="">Todos</option>
          @for (i of items.value(); track i.id) {
            <option [value]="i.id" [selected]="i.id === itemId()">{{ i.name }}</option>
          }
        </select>
      </label>
      <mw-date-range [from]="from() ?? ''" [to]="to() ?? ''" (changed)="filter($event)" />
      <div class="flex flex-wrap gap-1" role="group" aria-label="Tipo de movimiento">
        @for (k of kinds; track k.id) {
          <button
            class="rounded-plot min-h-11 px-3 font-medium"
            [class]="(kind() ?? '') === k.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
            [attr.aria-pressed]="(kind() ?? '') === k.id"
            (click)="filter({ kind: k.id })"
          >
            {{ k.label }}
          </button>
        }
      </div>
    </mw-filters>
    <section class="panel" aria-label="Historial de movimientos">
      <mw-movements [itemId]="itemId()" [kind]="kind()" [q]="q()" [from]="from()" [to]="to()" />
    </section>
  `,
})
export class MovementsPage {
  protected readonly chosen = chosen;
  readonly q = input<string>();
  readonly kind = input<string>();
  readonly itemId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly items = live<ItemView[]>(() => '/api/v1/items');
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly router = inject(Router);
  protected readonly tabs = STOCK_TABS;
  protected readonly kinds = [
    { id: '', label: 'Todos' },
    ...MOVEMENT_KINDS.map((id) => ({ id: id as string, label: `${MOVEMENT_LABELS[id]}s` })),
  ];

  protected pick(event: Event) {
    this.filter({ itemId: (event.target as HTMLSelectElement).value });
  }
  private timer?: ReturnType<typeof setTimeout>;
  protected search(event: Event) {
    const q = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.filter({ q }, true), 250);
  }
  protected filter(change: Record<string, string>, replaceUrl = false) {
    const queryParams = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl });
  }
}
