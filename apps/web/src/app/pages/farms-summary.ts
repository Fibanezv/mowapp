import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { FarmView } from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FARM_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { CropStrip } from '../widgets/crop-strip';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** Las fincas de un vistazo: su plano, lo que hacen y lo que llevan plantado. */
@Component({
  selector: 'mw-farms-summary',
  imports: [Archived, CropStrip, Icon, Listing, Metrics, PageTitle, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Fincas</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="farms" to="/campo/fincas/detalle" label="Archivadas" />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.farmForm()">
            <mw-icon name="plus" />Nueva finca
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Fincas" [tabs]="tabs" />
    @if (farm.data(); as data) {
      @if (data.farms.length) {
        @if (onlyList()) {
          <mw-listing title="Listado de fincas" label="Tus fincas" [items]="cards()" />
        } @else if (farm.plots().length) {
          <mw-metrics
            class="mb-4"
            [plots]="false"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
            [farmId]="farmId() ?? ''"
          />
          <div class="grid items-start gap-4">
            <mw-tile title="Cultivos de cada finca">
              <ul class="flex flex-col gap-6">
                @for (s of crops(); track s.id) {
                  <li>
                    <p class="mb-2 flex items-baseline justify-between gap-3">
                      <span class="font-medium">{{ s.name }}</span><span class="text-ink-2 text-sm">{{
                        s.size
                      }}</span>
                    </p>
                    <mw-crop-strip [crops]="s.crops" />
                  </li>
                }
              </ul>
            </mw-tile>
          </div>
        } @else {
          <mw-state
            class="panel p-5"
            title="Todavía no hay parcelas"
            text="Al añadirlas a tus fincas verás aquí sus cifras."
          >
            <mw-scene name="plots" />
          </mw-state>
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
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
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
    return this.farm.sites().map((site): ListItem => {
      const n = site.plots.length;
      const plots = n === 1 ? '1 parcela' : `${n || 'Sin'} parcelas`;
      return {
        id: site.id,
        name: site.name,
        link: ['/campo/fincas', site.id],
        art: { site },
        value: this.farm.area(site.plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0)),
        detail: [farms.find((f) => f.id === site.id)?.location, plots].filter(Boolean).join(', '),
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
        })),
      })),
  );
}
