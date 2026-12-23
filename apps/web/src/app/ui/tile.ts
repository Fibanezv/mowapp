import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';

/** Bloque del panel: título, dato de apoyo y contenido. Con `link`, el título lleva al detalle. */
@Component({
  selector: 'mw-tile',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel flex h-full min-w-0 flex-col p-5' },
  template: `
    <header class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="title">
        @if (link()) {
          <a
            class="-my-2.5 inline-block py-2.5 underline-offset-4 hover:underline"
            [routerLink]="link()"
            [queryParams]="query()"
            >{{ title() }}</a
          >
        } @else {
          {{ title() }}
        }
      </h2>
      @if (note()) {
        <p class="text-ink-2 text-right text-sm">{{ note() }}</p>
      }
    </header>
    <ng-content />
  `,
})
export class Tile {
  readonly title = input.required<string>();
  readonly note = input('');
  readonly link = input('');
  readonly query = input<Params>({});
}
