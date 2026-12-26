import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const SMALL = /^(de|del|la|las|los|el|y|e)$/;
/** Sin contar «de», «la» y otras palabras cortas. */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => w && !SMALL.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Iniciales de una persona o de un negocio. El nombre va siempre escrito al lado. */
@Component({
  selector: 'mw-initials',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-accent text-on-accent grid shrink-0 place-items-center font-semibold',
    'aria-hidden': 'true',
  },
  template: `{{ text() }}`,
})
export class Initials {
  readonly name = input.required<string>();
  protected readonly text = computed(() => initialsOf(this.name()));
}
