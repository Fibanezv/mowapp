import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { FarmView } from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { live } from '../core/records';
import { Session } from '../core/session';
import type { Site } from '../core/sites';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { PlotDrawing } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FARM_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';

interface Check {
  site: Site;
  label: string;
  count: number;
  link: string;
  query?: Params;
  warn?: boolean;
}

/** Las fincas de un vistazo: su plano, lo que hacen y lo que llevan plantado. */
@Component({
  selector: 'mw-farms-summary',
  imports: [CropTexture, Metrics, Icon, PlotDrawing, RouterLink, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Fincas</h1>
      @if (canEdit()) {
        <button class="btn btn-primary" (click)="editors.farmForm()">
          <mw-icon name="plus" />Nueva finca
        </button>
      }
    </header>
    <mw-tabs label="Fincas" [tabs]="tabs" />
    @if (farm.data(); as data) {
      @if (data.farms.length) {
        <ul
          class="mb-4 grid gap-4"
          [class]="
            cards().length > 2 ? 'sm:grid-cols-2 xl:grid-cols-3' : cards().length > 1 ? 'sm:grid-cols-2' : ''
          "
          aria-label="Tus fincas"
        >
          @for (c of cards(); track c.site.id) {
            <li class="min-w-0">
              <a
                class="panel group flex h-full flex-col overflow-hidden"
                [routerLink]="['/campo/fincas', c.site.id]"
              >
                <span
                  class="border-line flex h-40 items-center justify-center border-b bg-(--land) p-4 sm:h-52"
                  aria-hidden="true"
                >
                  @if (c.site.scene.shapes.length) {
                    <svg class="h-full w-full" [attr.viewBox]="'-1 -1 102 ' + (c.site.scene.height + 2)">
                      @for (shape of c.site.scene.shapes; track shape.plot.id) {
                        <g [mwPlot]="shape" [scale]="1.4" />
                      }
                    </svg>
                  } @else {
                    <span class="text-ink-2">Sin parcelas dibujadas</span>
                  }
                </span>
                <span class="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 sm:px-5">
                  <span class="min-w-0 flex-1 basis-40 leading-snug"
                    ><span class="block text-lg font-semibold underline-offset-4 group-hover:underline">{{
                      c.site.name
                    }}</span
                    ><span class="text-ink-2 block text-sm">{{ c.note }}</span></span
                  >
                  <span class="figure text-3xl whitespace-nowrap">{{ c.area }}</span>
                  <mw-icon class="text-ink-2 max-sm:hidden" name="right" [size]="18" />
                </span>
              </a>
            </li>
          }
        </ul>
        @if (farm.plots().length) {
          <mw-metrics
            class="mb-4"
            [plots]="false"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
            [farmId]="farmId() ?? ''"
          />
          <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
            <mw-tile title="Cultivos de cada finca">
              <ul class="flex flex-col gap-6">
                @for (s of crops(); track s.id) {
                  <li>
                    <p class="mb-2 flex items-baseline justify-between gap-3">
                      <span class="font-medium">{{ s.name }}</span><span class="text-ink-2 text-sm">{{
                        s.size
                      }}</span>
                    </p>
                    <div class="flex h-14 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
                      @for (c of s.crops; track c.name) {
                        <mw-crop-texture
                          class="min-w-0 basis-0"
                          wide
                          [style.flex-grow]="c.areaHa"
                          [crop]="c.crop"
                          [scale]="1.8"
                        />
                      }
                    </div>
                    <ul class="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                      @for (c of s.crops; track c.name) {
                        <li class="flex items-center gap-2">
                          <mw-crop-texture
                            class="size-5 shrink-0 rounded-[4px]"
                            [crop]="c.crop"
                            [scale]="3.5"
                          />
                          <span
                            >{{ c.name }} <span class="text-ink-2 tabular-nums">{{ c.text }}</span></span
                          >
                        </li>
                      }
                    </ul>
                  </li>
                }
              </ul>
            </mw-tile>
            <mw-tile title="Por revisar">
              <ul>
                @for (c of checks(); track c.site.id + c.label) {
                  <li class="border-line border-t">
                    <a
                      class="flex min-h-11 items-center justify-between gap-3 py-2 underline-offset-4 hover:underline"
                      [routerLink]="c.link"
                      [queryParams]="c.query"
                      ><span class="leading-snug"
                        >{{ c.label }} <span class="text-ink-2 block text-sm">{{ c.site.name }}</span></span
                      ><span class="font-medium tabular-nums" [class.text-danger]="c.warn">{{
                        c.count
                      }}</span></a
                    >
                  </li>
                } @empty {
                  <li class="text-ink-2">No hay nada pendiente.</li>
                }
              </ul>
            </mw-tile>
          </div>
        }
      } @else {
        <mw-state
          class="panel p-5"
          title="Todavía no hay fincas"
          text="Sirven para agrupar parcelas. Si solo tienes una explotación, no hacen falta."
        >
          <mw-scene name="plots" />
        </mw-state>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las fincas"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class FarmsSummaryPage {
  readonly from = input<string>();
  readonly farmId = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = FARM_TABS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  private readonly farms = live<FarmView[]>(() => '/api/v1/farms?archived=false');

  protected readonly cards = computed(() => {
    const farms = this.farms.hasValue() ? this.farms.value() : [];
    return this.farm.sites().map((site) => {
      const n = site.plots.length;
      const plots = n === 1 ? '1 parcela' : `${n || 'Sin'} parcelas`;
      return {
        site,
        area: this.farm.area(site.plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0)),
        note: [farms.find((f) => f.id === site.id)?.location, plots].filter(Boolean).join(', '),
      };
    });
  });
  protected readonly crops = computed(() =>
    this.farm
      .sites()
      .filter((s) => s.plots.length)
      .map((s) => ({
        id: s.id,
        name: s.name,
        size: this.farm.size(s),
        crops: areaBy(s.plots, (p) => p.crop ?? 'Sin cultivo').map((g) => ({
          ...g,
          crop: s.plots.some((p) => p.crop === g.name) ? g.name : null,
          text: this.farm.area(g.areaHa),
        })),
      })),
  );
  protected readonly checks = computed<Check[]>(() =>
    this.farm
      .sites()
      .flatMap((site): Check[] => {
        const plots = (label: string, count: number): Check => ({
          site,
          label,
          count,
          link: `/campo/fincas/${site.id}/parcelas`,
        });
        return [
          {
            site,
            label: 'Tareas atrasadas',
            count: this.farm.late(site),
            link: '/agenda',
            query: { vista: 'lista', farmId: site.id },
            warn: true,
          },
          plots('Parcelas sin cultivo', site.plots.filter((p) => !p.crop).length),
          plots('Parcelas sin dibujar en el mapa', site.plots.filter((p) => !p.ring.length).length),
          plots('Parcelas sin superficie', site.plots.filter((p) => !p.areaHa).length),
        ];
      })
      .filter((c) => c.count)
      .sort((a, b) => Number(b.warn ?? false) - Number(a.warn ?? false)),
  );
}
