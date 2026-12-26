import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { paint, type Share } from '../core/shares';
import { REST } from '../core/tones';
import { Split } from './split';

/**
 * De qué se compone cada cosa, en una barra partida por colores. Lo que se repite de una a otra lleva siempre el
 * mismo color. Con una sola parte no hay nada que repartir: basta con decirla.
 */
@Component({
  selector: 'mw-shares',
  imports: [RouterLink, Split],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block min-w-0' },
  template: `<ul class="grid gap-x-10 @3xl:grid-cols-2">
    @for (r of rows(); track r.id) {
      <li class="border-line border-t py-3.5">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h3 class="min-w-0 font-medium break-words">
            @if (r.link) {
              <a class="underline-offset-4 hover:underline" [routerLink]="r.link">{{ r.name }}</a>
            } @else {
              {{ r.name }}
            }
          </h3>
          <span class="font-semibold whitespace-nowrap tabular-nums">{{ r.total }}</span>
        </div>
        @if (r.parts.length > 1) {
          <mw-split [parts]="r.parts" />
        } @else {
          <p class="text-ink-2 text-sm">{{ r.only }}</p>
        }
      </li>
    }
  </ul>`,
})
export class Shares {
  readonly items = input.required<Share[]>();
  /** Lo que se dice cuando todo es de una sola parte. */
  readonly single = input('Todo es');
  protected readonly rows = computed(() => {
    const colors = paint(this.items());
    return this.items().map((item, i) => ({
      ...item,
      // «Sin cosecha anotada» ya es una frase.
      only: /^Sin /.test(item.parts[0]?.name ?? '')
        ? item.parts[0]!.name
        : `${this.single()} ${item.parts[0]?.name}`,
      parts: item.parts.map((p) => ({ ...p, fill: p.fill ?? colors[i]!.get(p.name) ?? REST })),
    }));
  });
}
