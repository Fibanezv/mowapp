import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LotView } from '@mowapp/shared';
import { expiry, longDate, quantity } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Editors, free } from './editors';
import { MovementList } from './movement-list';

/** Ficha de un lote: de qué cosecha viene, cuánto queda y por dónde ha pasado. */
@Component({
  selector: 'mw-lot',
  imports: [Icon, MovementList, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-6xl' },
  template: `
    <a class="text-ink-2 mb-1 inline-flex min-h-11 items-center gap-1 font-medium" routerLink="/almacen/lotes"
      ><mw-icon name="left" [size]="18" />Lotes</a
    >
    @if (lot(); as l) {
      <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="title text-2xl break-words">Lote {{ l.code }}</h1>
          <a class="underline underline-offset-4" [routerLink]="['/almacen/articulos', l.itemId]">{{
            l.item
          }}</a>
        </div>
        @if (session.can('stock.manage')) {
          <button class="btn btn-quiet" (click)="editors.lot(l)">Editar</button>
        }
      </header>
      <div class="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div class="grid gap-4">
          <section class="panel p-5" aria-label="Existencias">
            <p class="text-ink-2 text-sm">Queda</p>
            <p class="figure text-3xl">{{ quantity(l.quantity, l.unit) }}</p>
            <p class="text-ink-2 mt-1">De {{ quantity(l.entered, l.unit) }} que entraron</p>
            @if (l.reserved) {
              <p class="mt-1">
                {{ quantity(free(l), l.unit) }} libres, {{ quantity(l.reserved, l.unit) }} en pedidos
                confirmados
              </p>
            }
            @if (l.expiresAt) {
              <p class="mt-3 font-medium" [class.text-danger]="l.quantity && expiry(l.expiresAt).warn">
                {{ expiry(l.expiresAt).text }}
              </p>
            }
            @if (l.notes) {
              <p class="border-line mt-3 border-t pt-3 text-sm whitespace-pre-line">{{ l.notes }}</p>
            }
          </section>
          <section class="panel p-5" aria-labelledby="origen">
            <h2 id="origen" class="title mb-2">Origen</h2>
            <ul>
              @for (o of l.origins; track o.activityId) {
                <li class="border-line border-t py-2 leading-snug">
                  <p class="font-medium">{{ o.plotName }}</p>
                  <p class="text-ink-2 text-sm">
                    {{ o.crop ? o.crop + ', cosechado' : 'Cosechado' }} el {{ longDate(o.date) }}
                  </p>
                </li>
              } @empty {
                <li class="text-ink-2 border-line border-t py-2">No viene de una cosecha anotada.</li>
              }
            </ul>
          </section>
        </div>
        <section class="panel" aria-labelledby="recorrido">
          <h2 id="recorrido" class="title border-line border-b px-5 py-4">Recorrido</h2>
          <mw-movements [lotId]="l.id" />
        </section>
      </div>
    } @else if (resource.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Lote</h1>
      <mw-state
        kind="error"
        title="No se ha podido abrir este lote"
        action="Reintentar"
        (act)="resource.reload()"
      />
    } @else {
      <h1 class="title mb-4 text-2xl">Lote</h1>
      <mw-state kind="loading" />
    }
  `,
})
export class LotPage {
  readonly id = input.required<string>();
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  protected readonly quantity = quantity;
  protected readonly longDate = longDate;
  protected readonly expiry = expiry;
  protected readonly free = free;
  protected readonly resource = live<LotView>(() => `/api/v1/lots/${this.id()}`);
  protected readonly lot = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
}
