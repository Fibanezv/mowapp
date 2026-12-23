import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Bloque del panel: título, dato de apoyo y contenido. */
@Component({
  selector: 'mw-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel flex h-full min-w-0 flex-col p-5' },
  template: `
    <header class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="title">{{ title() }}</h2>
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
}
