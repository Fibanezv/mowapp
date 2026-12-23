import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isLow, ITEM_CATEGORY_LABELS, type ItemView } from '@mowapp/shared';
import { expiry, price, quantity } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Editors, free } from './editors';
import { MovementList } from './movement-list';

@Component({
  selector: 'mw-stock-item',
  imports: [Icon, MovementList, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-6xl' },
  template: `
    <a class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium" routerLink="/almacen"
      ><mw-icon name="left" [size]="18" />Almacén</a
    >
    @if (item(); as i) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 class="title text-2xl break-words">{{ i.name }}</h1>
        @if (canEdit()) {
          <div class="flex flex-wrap gap-2">
            @if (i.archived) {
              <button class="btn btn-primary" (click)="restore(i)">Recuperar</button>
            } @else {
              <button class="btn btn-quiet" (click)="editors.item(i)">Editar</button>
              <button class="btn btn-quiet" (click)="archive(i)">Archivar</button>
            }
          </div>
        }
      </header>
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div class="grid gap-4">
          <section class="panel p-5" aria-label="Existencias">
            <p class="text-ink-2 text-sm">{{ i.archived ? 'Archivado' : 'Hay' }}</p>
            <p class="figure text-3xl">{{ quantity(i.quantity, i.unit) }}</p>
            @if (i.reserved) {
              <p class="mt-1">{{ quantity(free(i), i.unit) }} libres</p>
              <p class="text-ink-2 text-sm">
                {{ quantity(i.reserved, i.unit) }} en pedidos confirmados, sin entregar
              </p>
            }
            @if (low()) {
              <p class="text-danger mt-1 font-semibold">Por debajo del mínimo</p>
            }
            @if (canEdit() && !i.archived) {
              <div class="mt-4 grid grid-cols-2 gap-2">
                <button class="btn btn-primary" (click)="editors.movement(i, 'entrada')">Entrada</button>
                <button class="btn btn-quiet" [disabled]="!free(i)" (click)="editors.movement(i, 'salida')">
                  Salida
                </button>
                <button
                  class="btn btn-quiet col-span-2"
                  [disabled]="i.trackLots && !i.lots.length"
                  (click)="editors.movement(i, 'ajuste')"
                >
                  Corregir existencias
                </button>
              </div>
            }
            <dl class="mt-4 text-sm">
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f[0] }}</dt>
                  <dd class="text-right font-medium">{{ f[1] }}</dd>
                </div>
              }
            </dl>
            @if (i.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ i.notes }}</p>
            }
          </section>
          @if (i.trackLots) {
            <section class="panel" aria-labelledby="lotes">
              <h2 id="lotes" class="title px-5 pt-5 pb-3">Lotes con existencias</h2>
              <ul>
                @for (l of i.lots; track l.id) {
                  <li class="border-line border-t">
                    <a
                      class="hover:bg-sunken flex min-h-14 items-center justify-between gap-3 px-5 py-2 leading-snug"
                      [routerLink]="['/almacen/lotes', l.id]"
                    >
                      <span class="min-w-0"
                        ><span class="block font-medium break-words">{{ l.code }}</span>
                        @if (l.expiresAt) {
                          <span
                            class="text-sm"
                            [class]="expiry(l.expiresAt).warn ? 'text-danger' : 'text-ink-2'"
                            >{{ expiry(l.expiresAt).text }}</span
                          >
                        }
                      </span>
                      <span class="text-right whitespace-nowrap tabular-nums"
                        >{{ quantity(l.quantity, i.unit) }}
                        @if (l.reserved) {
                          <span class="text-ink-2 block text-sm">{{ quantity(free(l), i.unit) }} libres</span>
                        }
                      </span>
                    </a>
                  </li>
                } @empty {
                  <li class="text-ink-2 border-line border-t px-5 py-4">Ningún lote con existencias.</li>
                }
              </ul>
              <a
                class="border-line flex min-h-11 items-center border-t px-5 font-medium underline underline-offset-4"
                routerLink="/almacen/lotes"
                [queryParams]="{ itemId: i.id, state: 'all' }"
                >Ver también los agotados</a
              >
            </section>
          }
        </div>
        <section class="panel" aria-labelledby="historial">
          <h2 id="historial" class="title border-line border-b px-5 py-4">Movimientos</h2>
          <mw-movements [itemId]="i.id" />
        </section>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Artículo</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir este artículo"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Artículo</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class StockItemPage {
  readonly id = input.required<string>();
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly quantity = quantity;
  protected readonly expiry = expiry;
  protected readonly free = free;
  protected readonly resource = live<ItemView>(() => `/api/v1/items/${this.id()}`);
  protected readonly item = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly low = computed(() => !!this.item() && isLow(this.item()!));
  protected readonly canEdit = computed(() => this.session.can('stock.manage'));
  protected readonly facts = computed(() => {
    const i = this.item();
    if (!i) return [];
    const rows: [string, string | null | false][] = [
      ['Categoría', ITEM_CATEGORY_LABELS[i.category]],
      ['Mínimo', i.min ? quantity(i.min, i.unit) : 'Sin aviso'],
      ['Coste medio', i.unitCost !== null && `${price(i.unitCost)} por ${i.unit}`],
      ['Valor', i.unitCost !== null && price(+(i.unitCost * i.quantity).toFixed(2))],
      ['Cultivo', i.crop],
      ['Por lotes', i.trackLots ? 'Sí' : 'No'],
    ];
    return rows.filter(([, value]) => value);
  });

  protected async archive(i: ItemView) {
    if (await this.records.archive(`/items/${i.id}`, i.name)) await this.router.navigate(['/almacen']);
  }
  protected restore(i: ItemView) {
    return this.records.run('POST', `/items/${i.id}/restore`, `Recuperado: ${i.name}`);
  }
}
