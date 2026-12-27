import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { Figures } from '@mowapp/shared';
import { Crops } from '../core/crops';
import { Farm } from '../core/farm';
import { Editors } from '../pages/editors';
import { Icon, type IconName } from '../ui/icon';

interface Step {
  title: string;
  text: string;
  icon: IconName;
  done: boolean;
  action: string;
  /** Abre un formulario o lleva a una página. */
  run?: () => void;
  link?: string;
  query?: Params;
}

/** Qué crear en una empresa nueva y en qué orden: finca, parcelas, cultivos y labores. Al terminar, desaparece. */
@Component({
  selector: 'mw-first-steps',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (next() >= 0) {
      <section class="panel" aria-labelledby="primeros-pasos">
        <header class="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3 sm:px-5">
          <h2 id="primeros-pasos" class="title text-lg">Primeros pasos</h2>
          <p class="text-ink-2 text-sm">{{ count() }} de {{ steps().length }} hechos</p>
        </header>
        <ol>
          @for (s of steps(); track s.title; let i = $index) {
            <li
              class="border-line flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-4 py-4 sm:flex-nowrap sm:px-5"
              [attr.aria-current]="i === next() ? 'step' : null"
            >
              <span
                class="grid size-10 shrink-0 place-items-center rounded-md"
                [class]="i === next() ? 'bg-accent text-on-accent' : 'bg-sunken text-ink-2'"
                ><mw-icon [name]="s.done ? 'check' : s.icon"
              /></span>
              <div class="min-w-0 flex-1">
                <h3 class="font-semibold" [class.text-ink-2]="i !== next()">
                  {{ i + 1 }}. {{ s.title }}
                  @if (s.done) {
                    <span class="sr-only">, hecho</span>
                  }
                </h3>
                <p class="text-ink-2 text-sm">{{ s.text }}</p>
              </div>
              @if (i === next()) {
                @if (s.link) {
                  <a class="btn btn-primary max-sm:w-full" [routerLink]="s.link" [queryParams]="s.query"
                    ><mw-icon name="plus" />{{ s.action }}</a
                  >
                } @else {
                  <button class="btn btn-primary max-sm:w-full" (click)="s.run!()">
                    <mw-icon name="plus" />{{ s.action }}
                  </button>
                }
              }
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class FirstSteps {
  /** `null` mientras se cargan: aún no se sabe si hay labores. */
  readonly figures = input.required<Figures | null>();
  private readonly farm = inject(Farm);
  private readonly crops = inject(Crops);
  private readonly editors = inject(Editors);

  protected readonly steps = computed((): Step[] => {
    const farms = this.farm.data()?.farms ?? [];
    const plots = this.farm.plots();
    const listed = !!this.crops.list().length;
    return [
      {
        title: 'Finca',
        text: 'Crea la finca. Después podrás añadir más.',
        icon: 'farm',
        done: !!farms.length || !!plots.length,
        action: 'Nueva finca',
        run: () => void this.editors.farmForm(),
      },
      {
        title: 'Parcelas',
        text: 'Dibuja cada parcela sobre la foto aérea. Con ella salen el plano, la superficie y el tiempo.',
        icon: 'plot',
        done: !!plots.length,
        action: 'Nueva parcela',
        link: '/campo/parcelas/nueva',
        query: farms.length === 1 ? { finca: farms[0]!.id } : {},
      },
      {
        title: 'Cultivos',
        text: listed
          ? 'Indica qué cultivo hay en cada parcela.'
          : 'Añade los cultivos que tengas y después indica en qué parcela está cada uno.',
        icon: 'crop',
        done: plots.some((p) => p.crop),
        action: listed ? 'Añadir a una parcela' : 'Nuevo cultivo',
        run: () =>
          void (listed
            ? this.editors.planting(undefined, plots.length === 1 ? plots[0]!.id : '')
            : this.editors.crop()),
      },
      {
        title: 'Labores',
        text: 'Anota el trabajo, el riego y las cosechas. De ahí salen las cifras de cada finca.',
        icon: 'work',
        done: !this.figures() || !!this.figures()!.work.length,
        action: 'Anotar labor',
        run: () => void this.editors.activity(),
      },
    ];
  });
  protected readonly count = computed(() => this.steps().filter((s) => s.done).length);
  /** El primero que falta. -1: están todos. */
  protected readonly next = computed(() => this.steps().findIndex((s) => !s.done));
}
