import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PlantingView } from '@mowapp/shared';
import { areaOf } from '../core/areas';
import { Crops, plotsOf } from '../core/crops';
import { Farm } from '../core/farm';
import { dayDiff, longDate } from '../core/format';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Amounts } from '../ui/amounts';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CROP_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';

/** Avisos que se enseñan de una vez. */
const TOP = 8;

/** Los cultivos de un vistazo: dónde están, lo que dan y lo que falta por anotar. */
@Component({
  selector: 'mw-crops-summary',
  imports: [Archived, Amounts, CropTexture, Icon, Metrics, RouterLink, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Cultivos</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="crops" to="/campo/cultivos/detalle" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.crop()">
            <mw-icon name="plus" />Nuevo cultivo
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Cultivos" [tabs]="tabs" />
    @if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los cultivos"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="crops.resource.reload(); plantings.reload(); farm.board.reload()"
      />
    } @else if (!ready()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!crops.list().length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay cultivos"
        text="Añade los que tengas, con sus variedades, y podrás elegirlos en cada parcela."
      >
        <mw-scene name="plots" />
      </mw-state>
    } @else {
      @if (cards().length) {
        <ul
          class="mb-6 grid gap-4 sm:grid-cols-2"
          [class]="cards().length % 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
          aria-label="Cultivos en curso"
        >
          @for (c of cards(); track c.crop.id) {
            <li class="min-w-0">
              <a
                class="panel group flex h-full flex-col overflow-hidden"
                [routerLink]="['/campo/cultivos', c.crop.id]"
              >
                <mw-crop-texture class="h-24 sm:h-32" wide [crop]="c.crop.name" [scale]="1.6" />
                <span class="flex flex-1 items-center gap-3 px-4 py-3">
                  <span class="min-w-0 flex-1 leading-snug"
                    ><span class="block font-semibold underline-offset-4 group-hover:underline">{{
                      c.crop.name
                    }}</span
                    ><span class="text-ink-2 block text-sm">{{ c.where }}</span></span
                  >
                  <span class="figure text-xl whitespace-nowrap">{{ c.area }}</span>
                </span>
              </a>
            </li>
          }
        </ul>
      }
      <mw-metrics
        class="mb-4"
        by="crop"
        [plots]="false"
        [cropId]="cropId() ?? ''"
        [farmId]="farmId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
        <mw-tile title="Superficie por variedad">
          @if (varieties().length) {
            <mw-amounts [items]="varieties()" />
          } @else {
            <p class="text-ink-2">No hay nada plantado ahora.</p>
          }
        </mw-tile>
        <mw-tile title="Por revisar">
          <ul>
            @for (c of checks().slice(0, top); track c.id) {
              <li class="border-line border-t">
                <a class="group flex min-h-11 items-center justify-between gap-3 py-2" [routerLink]="c.link"
                  ><span class="min-w-0 leading-snug"
                    ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                      c.name
                    }}</span
                    ><span class="text-sm" [class]="c.warn ? 'text-danger font-medium' : 'text-ink-2'">{{
                      c.text
                    }}</span></span
                  ><mw-icon class="text-ink-2" name="right" [size]="16"
                /></a>
              </li>
            } @empty {
              <li class="text-ink-2">No hay nada pendiente.</li>
            }
          </ul>
          @if (checks().length > top) {
            <p class="text-ink-2 mt-2 text-sm">Y {{ checks().length - top }} más.</p>
          }
        </mw-tile>
      </div>
    }
  `,
})
export class CropsSummaryPage {
  readonly from = input<string>();
  readonly to = input<string>();
  readonly farmId = input<string>();
  readonly cropId = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly crops = inject(Crops);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = CROP_TABS;
  protected readonly top = TOP;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly plantings = live<PlantingView[]>(() => '/api/v1/plantings');

  protected readonly ready = computed(
    () => this.crops.resource.hasValue() && this.plantings.hasValue() && !!this.farm.data(),
  );
  protected readonly failed = computed(
    () =>
      !this.ready() &&
      [this.crops.resource, this.plantings, this.farm.board].some((r) => r.status() === 'error'),
  );
  /** Los que hay ahora en el campo, primero los que más ocupan. */
  protected readonly cards = computed(() =>
    this.crops
      .list()
      .map((crop) => {
        const plots = plotsOf(crop.id, this.plantings.value()!, this.farm.plots());
        const ha = areaOf(plots);
        return {
          crop,
          plots,
          ha,
          where: plots.length > 2 ? `${plots.length} parcelas` : plots.map((p) => p.name).join(', '),
          area: ha ? this.farm.area(ha) : '',
        };
      })
      .filter((c) => c.plots.length)
      .sort((a, b) => b.ha - a.ha || a.crop.name.localeCompare(b.crop.name)),
  );
  protected readonly varieties = computed(() => {
    const plots = this.farm.plots();
    const groups = new Map<string, { crop: string; variety: string | null; plots: Set<string> }>();
    for (const p of this.plantings.value()!) {
      if (p.status !== 'active' || !plots.some((o) => o.id === p.plotId)) continue;
      const key = `${p.cropId} ${p.variety}`;
      const group = groups.get(key) ?? { crop: p.crop, variety: p.variety, plots: new Set() };
      group.plots.add(p.plotId);
      groups.set(key, group);
    }
    return [...groups.values()]
      .map((g) => {
        const own = plots.filter((p) => g.plots.has(p.id));
        const ha = areaOf(own);
        return {
          name: [g.crop, g.variety].filter(Boolean).join(', '),
          value: ha,
          text: ha ? this.farm.area(ha) : 'Sin superficie',
          detail: own.length === 1 ? '1 parcela' : `${own.length} parcelas`,
        };
      })
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  });
  protected readonly checks = computed(() => {
    const plantings = this.plantings.value()!;
    return [
      ...plantings
        .filter((p) => p.status === 'planned' && p.plantedAt && dayDiff(p.plantedAt) < 0)
        .map((p) => ({
          id: p.id,
          name: `${p.crop} en ${p.plotName}`,
          text: `Previsto para el ${longDate(p.plantedAt!)}`,
          link: ['/campo/cultivos', p.cropId, 'parcelas'],
          warn: true,
        })),
      ...this.farm
        .plots()
        .filter((p) => !p.crop)
        .map((p) => ({
          id: p.id,
          name: p.name,
          text: 'Parcela sin cultivo',
          link: ['/campo/parcelas', p.id, 'cultivos'],
          warn: false,
        })),
      ...this.crops
        .list()
        .filter((c) => !plantings.some((p) => p.cropId === c.id && p.status !== 'finished'))
        .map((c) => ({
          id: c.id,
          name: c.name,
          text: 'No está en ninguna parcela',
          link: ['/campo/cultivos', c.id],
          warn: false,
        })),
    ];
  });
}
