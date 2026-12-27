import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { PlantingView } from '@mowapp/shared';
import { TONE } from '../core/tones';
import { areaOf } from '../core/areas';
import { Crops, plotsOf } from '../core/crops';
import { Farm } from '../core/farm';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CROP_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** Los cultivos de un vistazo: dónde están, lo que dan y lo que falta por anotar. */
@Component({
  selector: 'mw-crops-summary',
  imports: [Amounts, Archived, Icon, Listing, Metrics, PageTitle, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Cultivos</h1>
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
    } @else if (onlyList()) {
      <mw-listing title="Listado de cultivos" label="Cultivos" [items]="cards()" />
    } @else {
      <mw-metrics
        class="mb-4"
        by="crop"
        [plots]="false"
        [cropId]="cropId() ?? ''"
        [farmId]="farmId() ?? ''"
        [from]="from() ?? ''"
        [to]="to() ?? ''"
      />
      <div class="grid gap-4">
        <mw-tile title="Superficie por variedad">
          @if (varieties().length) {
            <mw-amounts [color]="tone.harvest" [items]="varieties()" />
          } @else {
            <p class="text-ink-2">No hay nada plantado ahora.</p>
          }
        </mw-tile>
      </div>
    }
  `,
})
export class CropsSummaryPage {
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
  protected readonly tone = TONE;
  readonly from = input<string>();
  readonly to = input<string>();
  readonly farmId = input<string>();
  readonly cropId = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly crops = inject(Crops);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = CROP_TABS;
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
  /** Primero los que más ocupan ahora. */
  protected readonly cards = computed(() =>
    this.crops
      .list()
      .map((crop) => {
        const plots = plotsOf(crop.id, this.plantings.value()!, this.farm.plots());
        return { crop, plots, ha: areaOf(plots) };
      })
      .sort((a, b) => b.ha - a.ha || a.crop.name.localeCompare(b.crop.name))
      .map(({ crop, plots, ha }): ListItem => ({
        id: crop.id,
        name: crop.name,
        link: ['/campo/cultivos', crop.id],
        detail:
          plots.length > 2
            ? `${plots.length} parcelas`
            : plots.map((p) => p.name).join(', ') || 'En ninguna parcela',
        value: ha ? this.farm.area(ha) : '',
        art: { crops: [crop.name] },
      })),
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
}
