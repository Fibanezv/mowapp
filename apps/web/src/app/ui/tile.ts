import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { Icon } from './icon';

export interface TableData {
  head: string[];
  rows: string[][];
}

/** Parcela de contenido. Todo gráfico ofrece sus datos también en tabla. */
@Component({
  selector: 'mw-tile',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full min-h-0 flex-col', '[class]': 'tone()' },
  styles: `
    :host {
      background: var(--surface);
      color: var(--ink);
      --soft: var(--ink-2);
    }
    :host(.sun) {
      background: var(--sun-tile);
      color: var(--on-sun);
      --soft: var(--on-sun-2);
    }
    :host(.water) {
      background: var(--water-tile);
      color: var(--on-water);
      --soft: var(--on-water-2);
    }
    .soft {
      color: var(--soft);
    }
  `,
  template: `
    <header class="flex items-start gap-2 pt-3 pr-2 pl-4">
      <div class="min-w-0 flex-1 pt-1">
        <h2 class="wide text-[17px] leading-tight">{{ title() }}</h2>
        @if (note()) {
          <p class="soft text-sm">{{ note() }}</p>
        }
      </div>
      @if (table()) {
        <button
          class="grid size-11 shrink-0 place-items-center"
          [attr.aria-label]="(asTable() ? 'Ver gráfico: ' : 'Ver tabla: ') + title()"
          [attr.aria-pressed]="asTable()"
          (click)="asTable.set(!asTable())"
        >
          <mw-icon [name]="asTable() ? 'chart' : 'table'" [size]="18" />
        </button>
      }
    </header>
    @if (asTable() && table(); as t) {
      <div
        class="min-h-0 flex-1 overflow-auto px-4 pb-3"
        tabindex="0"
        role="region"
        [attr.aria-label]="'Tabla: ' + title()"
      >
        <table class="w-full text-left text-sm">
          <thead>
            <tr>
              @for (h of t.head; track h) {
                <th scope="col" class="py-1 pr-3">{{ h }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (r of t.rows; track $index) {
              <tr class="border-t border-current/20">
                @for (c of r; track $index) {
                  <td class="py-1.5 pr-3 tabular-nums">{{ c }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="flex min-h-0 flex-1 flex-col px-4 pt-2 pb-4"><ng-content /></div>
    }
  `,
})
export class Tile {
  readonly title = input.required<string>();
  readonly note = input('');
  readonly tone = input<'plain' | 'sun' | 'water'>('plain');
  readonly table = input<TableData>();
  protected readonly asTable = signal(false);
}
