import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MOVEMENT_KINDS, MOVEMENT_LABELS } from '@mowapp/shared';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { STOCK_TABS, Tabs } from '../ui/tabs';
import { Editors } from './editors';
import { MovementList } from './movement-list';

/** Los filtros viven en la dirección, como en las labores. */
@Component({
  selector: 'mw-movements-page',
  imports: [Icon, MovementList, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Movimientos</h1>
      @if (session.can('stock.manage')) {
        <button class="btn btn-primary" (click)="editors.movement()">
          <mw-icon name="plus" />Anotar movimiento
        </button>
      }
    </header>
    <mw-tabs label="Almacén" [tabs]="tabs" />
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="basis-64"
        ><span class="mb-1 block text-sm font-semibold">Buscar</span>
        <input
          class="field"
          type="search"
          placeholder="Artículo, lote o motivo"
          [value]="q() ?? ''"
          (input)="search($event)"
        />
      </label>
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
    </div>
    <section class="panel max-w-5xl has-[mw-scene]:max-w-none" aria-label="Historial de movimientos">
      <mw-movements [kind]="kind()" [q]="q()" />
    </section>
  `,
})
export class MovementsPage {
  readonly q = input<string>();
  readonly kind = input<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly router = inject(Router);
  protected readonly tabs = STOCK_TABS;
  protected readonly kinds = [
    { id: '', label: 'Todos' },
    ...MOVEMENT_KINDS.map((id) => ({ id: id as string, label: `${MOVEMENT_LABELS[id]}s` })),
  ];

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
