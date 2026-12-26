import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { isLow, type ItemView, type LotView } from '@mowapp/shared';
import { expiry, quantity } from '../core/format';
import { Icon } from '../ui/icon';
import { Tile } from '../ui/tile';

export interface Check {
  id: string;
  name: string;
  text: string;
  link: string | string[];
  query?: Params;
  warn: boolean;
}
/** Avisos que se enseñan de una vez. */
const TOP = 6;

export const lowChecks = (items: ItemView[]): Check[] =>
  items.filter(isLow).map((i) => ({
    id: i.id,
    name: i.name,
    text: `${i.quantity ? `Quedan ${quantity(i.quantity, i.unit)}` : 'No queda nada'}, el mínimo es ${quantity(i.min, i.unit)}`,
    link: ['/almacen/articulos', i.id],
    warn: true,
  }));
/** Los que caducan antes de un mes o ya han caducado, si queda algo. */
export const expiryChecks = (lots: LotView[]): Check[] =>
  lots
    .filter((l) => l.quantity && l.expiresAt && expiry(l.expiresAt).warn)
    .map((l) => ({
      id: l.id,
      name: `Lote ${l.code}`,
      text: expiry(l.expiresAt!).text,
      link: ['/almacen/lotes', l.id],
      warn: true,
    }));

/** Lo que conviene mirar, con su enlace. Si no hay nada, no ocupa sitio. */
@Component({
  selector: 'mw-checks',
  imports: [Icon, RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[hidden]': '!checks().length' },
  template: `<mw-tile title="Por revisar">
    <ul>
      @for (c of shown(); track c.id) {
        <li class="border-line border-t">
          <a
            class="group flex min-h-11 items-center justify-between gap-3 py-2"
            [routerLink]="c.link"
            [queryParams]="c.query"
            ><span class="min-w-0 leading-snug"
              ><span class="block font-medium underline-offset-4 group-hover:underline">{{ c.name }}</span
              ><span class="text-sm" [class]="c.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                c.text
              }}</span></span
            ><mw-icon class="text-ink-2" name="right" [size]="16"
          /></a>
        </li>
      }
    </ul>
    @if (checks().length > shown().length) {
      <p class="text-ink-2 mt-2 text-sm">Y {{ checks().length - shown().length }} más.</p>
    }
  </mw-tile>`,
})
export class Checks {
  readonly checks = input.required<Check[]>();
  protected readonly shown = computed(() => this.checks().slice(0, TOP));
}
