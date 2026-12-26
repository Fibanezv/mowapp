import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Icon, type IconName } from '../ui/icon';
import { Menu } from './menu';

/** Título de una página con el icono que tiene en el menú. */
@Component({
  selector: 'h1[mwTitle]',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'title flex items-center gap-3 text-2xl' },
  template: `
    @if (icon(); as name) {
      <span class="bg-accent text-on-accent grid size-10 shrink-0 place-items-center rounded-[8px]"
        ><mw-icon [name]="name" [size]="22"
      /></span>
    }
    <span class="min-w-0"><ng-content /></span>
  `,
})
export class PageTitle {
  private readonly menu = inject(Menu);
  /** Para las páginas que no están en el menú. */
  readonly own = input<IconName | ''>('', { alias: 'mwTitle' });
  protected readonly icon = computed(() => {
    if (this.own()) return this.own() as IconName;
    const path = this.menu.current();
    return this.menu
      .sections()
      .flatMap((s) => [s, ...s.pages])
      .find((p) => p.path === path)?.icon;
  });
}
