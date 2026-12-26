import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PLANTING_LABELS, type PlantingView } from '@mowapp/shared';
import { longDate, num } from '../core/format';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Editors } from './editors';

/** Lo que hay y ha habido plantado en una parcela. Aquí se añade y se corrige. */
@Component({
  selector: 'mw-plantings',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <header class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
      <h2 class="title">{{ title() }}</h2>
      @if (canEdit()) {
        <button
          class="btn btn-quiet"
          [attr.aria-label]="label()"
          (click)="editors.planting(undefined, plotId())"
        >
          <mw-icon name="plus" [size]="18" />Añadir cultivo
        </button>
      }
    </header>
    <ul>
      @for (c of list(); track c.id) {
        <li class="border-line flex min-h-14 items-center gap-3 border-t py-2">
          <div class="min-w-0 flex-1 leading-snug">
            <p class="font-medium">{{ c.crop }}{{ c.variety ? ', ' + c.variety : '' }}</p>
            <p class="text-ink-2 text-sm">{{ detail(c) }}</p>
          </div>
          <span class="text-sm" [class]="c.status === 'active' ? 'font-semibold' : 'text-ink-2'">{{
            labels[c.status]
          }}</span>
          @if (canEdit() && !c.locked) {
            <button
              class="btn btn-quiet btn-icon"
              [attr.aria-label]="'Editar ' + c.crop"
              (click)="editors.planting(c, plotId())"
            >
              <mw-icon name="edit" [size]="18" />
            </button>
          }
        </li>
      } @empty {
        @if (list()) {
          <li class="text-ink-2 border-line border-t py-3">Sin cultivos anotados.</li>
        }
      }
    </ul>
  `,
})
export class PlantingList {
  readonly title = input.required<string>();
  readonly plotId = input.required<string>();
  /** `null` mientras se cargan. */
  readonly list = input.required<PlantingView[] | null>();
  /** Nombre completo del botón cuando hay varias parcelas a la vista. */
  readonly label = input<string | null>(null);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly labels = PLANTING_LABELS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected detail(p: PlantingView) {
    return [
      p.campaign,
      p.plantedAt && `${p.status === 'planned' ? 'previsto para el' : 'desde el'} ${longDate(p.plantedAt)}`,
      p.finishedAt && `hasta el ${longDate(p.finishedAt)}`,
      p.plantCount && `${num(p.plantCount)} plantas`,
      p.spacing && `marco ${p.spacing}`,
    ]
      .filter(Boolean)
      .join(', ');
  }
}
