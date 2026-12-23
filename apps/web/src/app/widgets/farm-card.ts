import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, Router, RouterLink } from '@angular/router';
import type { Figures } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { eur, num } from '../core/format';
import { cents, within } from '../core/place';
import type { Site } from '../core/sites';
import { Icon, type IconName } from '../ui/icon';
import { FarmPlan } from './farm-plan';
import { WeatherWidget } from './weather';

interface Total {
  label: string;
  icon: IconName;
  value: string;
  link: string;
  query: Params;
  /** Cuántas van con retraso. */
  late?: number;
}

/** Una finca en el panel: tareas, totales del último año, plano y tiempo. El detalle está dentro de la finca. */
@Component({
  selector: 'mw-farm-card',
  imports: [FarmPlan, Icon, RouterLink, WeatherWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel @container/farm block min-w-0', role: 'region', '[attr.aria-label]': 'name()' },
  template: `
    <header class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2">
      <div>
        <h2 class="title text-lg">
          <button
            class="-my-1.5 flex min-h-11 items-center gap-1 text-left underline-offset-4 hover:underline"
            (click)="open()"
          >
            {{ name() }}<mw-icon name="right" [size]="18" />
          </button>
        </h2>
        <p class="text-ink-2 text-sm">{{ farm.size(site()) }}</p>
      </div>
      <dl class="flex flex-wrap gap-x-5 gap-y-1" aria-label="Tareas y totales de los últimos 12 meses">
        @for (t of totals(); track t.label) {
          <div class="flex items-center gap-2">
            <mw-icon class="text-primary" [name]="t.icon" [size]="20" />
            <div>
              <dt class="text-ink-2 text-xs">{{ t.label }}</dt>
              <dd class="figure text-lg whitespace-nowrap">
                <a
                  class="-my-2 inline-block py-2 underline-offset-4 hover:underline"
                  [routerLink]="t.link"
                  [queryParams]="t.query"
                  >{{ t.value }}
                  @if (t.late) {
                    <span class="text-danger ml-0.5 text-sm font-medium tracking-normal"
                      >{{ t.late }} {{ t.late === 1 ? 'atrasada' : 'atrasadas' }}</span
                    >
                  }
                </a>
              </dd>
            </div>
          </div>
        }
      </dl>
    </header>
    <!-- El plano deja libre la esquina del tiempo: así nunca tapa una parcela. -->
    <div class="relative overflow-hidden rounded-b-[7px] bg-(--land)">
      <mw-weather
        class="bg-surface border-line border m-3 mb-0 @2xl:absolute @2xl:m-0 @2xl:top-3 @2xl:right-3 @2xl:z-1 @2xl:w-52"
        [site]="site()"
      />
      <mw-farm-plan
        class="min-h-54 @2xl:mr-55 @2xl:min-h-68 @5xl:ml-55"
        links
        [margin]="4"
        [site]="site()"
        (pick)="open($event)"
      />
    </div>
  `,
})
export class FarmCard {
  readonly site = input.required<Site>();
  /** `null` mientras se cargan. */
  readonly figures = input.required<Figures | null>();
  protected readonly farm = inject(Farm);
  private readonly router = inject(Router);
  protected readonly name = computed(() => this.farm.nameOf(this.site()));
  protected readonly totals = computed<Total[]>(() => {
    const all = this.figures();
    const place = this.farm.placeOf(this.site());
    const work = within(all?.work ?? [], place);
    const sum = (key: 'minutes' | 'liters' | 'harvestKg') => work.reduce((s, w) => s + w[key], 0);
    const value = (text: string) => (all ? text : '…');
    const summary = { link: '/labores/resumen', query: place };
    return [
      {
        label: 'Tareas',
        icon: 'agenda',
        value: num(this.farm.pending(this.site()).length, 0),
        late: this.farm.late(this.site()),
        link: '/agenda',
        query: { vista: 'lista', ...place },
      },
      { label: 'Trabajo', icon: 'today', value: value(`${num(sum('minutes') / 60, 0)} h`), ...summary },
      { label: 'Riego', icon: 'water', value: value(`${num(sum('liters') / 1000, 0)} m³`), ...summary },
      {
        label: 'Cosecha',
        icon: 'harvest',
        value: value(`${num(sum('harvestKg'), 0)} kg`),
        link: '/labores/cosechas',
        query: place,
      },
      ...(this.farm.seesSales()
        ? [
            {
              label: 'Ventas',
              icon: 'sales' as const,
              value: value(eur(cents(within(all?.sales ?? [], place)))),
              link: '/ventas/resumen',
              query: {},
            },
          ]
        : []),
    ];
  });

  /** Entra en la finca o en una de sus parcelas. */
  protected open(plotId: string | null = null) {
    this.farm.chooseFarm(this.site().id);
    this.farm.plotId.set(plotId);
    void this.router.navigate(['/campo']);
  }
}
