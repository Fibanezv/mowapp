import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IRRIGATION_LABELS } from '@mowapp/shared';
import { TONE } from '../core/tones';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { num } from '../core/format';
import { coverOf } from '../core/series';
import { Session } from '../core/session';
import { Amounts } from '../ui/amounts';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { PLOT_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { Archived } from '../widgets/archived';
import { FarmPlans } from '../widgets/farm-plans';
import { Metrics } from '../widgets/metrics';
import { type ListItem, Listing } from '../widgets/listing';
import { PageTitle } from '../shell/page-title';

/** Parcelas que se nombran; el resto está en el detalle. */
const TOP = 6;

/** Las parcelas de un vistazo: el plano de cada finca, lo que dan y lo que falta por anotar. */
@Component({
  selector: 'mw-plots-summary',
  imports: [
    Amounts,
    Archived,
    FarmPlans,
    Icon,
    Listing,
    Metrics,
    PageTitle,
    RouterLink,
    Scene,
    State,
    Tabs,
    Tile,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Parcelas</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived path="plots" to="/campo/parcelas/detalle" label="Archivadas" />
        @if (canEdit()) {
          <a class="btn btn-primary" routerLink="/campo/parcelas/nueva"
            ><mw-icon name="plus" />Nueva parcela</a
          >
        }
      </div>
    </header>
    <mw-tabs label="Parcelas" [tabs]="tabs" />
    @if (farm.data()) {
      @if (farm.plots().length) {
        @if (onlyList()) {
          <mw-listing title="Listado de parcelas" label="Parcelas" [items]="cards()" />
        } @else {
          <mw-metrics
            class="mb-4"
            by="plot"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
            [farmId]="farmId() ?? ''"
            [plotId]="plotId() ?? ''"
          />
          <div class="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
            <mw-tile title="Superficie por parcela" [note]="total()">
              <mw-amounts [items]="sizes()" />
              @if (farm.plots().length > sizes().length) {
                <a
                  class="mt-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                  routerLink="/campo/parcelas/detalle"
                  >Ver las {{ farm.plots().length }} parcelas</a
                >
              }
            </mw-tile>
            <div class="grid min-w-0 gap-4">
              <mw-tile title="Superficie por riego"
                ><mw-amounts [color]="tone.water" [items]="irrigation()"
              /></mw-tile>
            </div>
          </div>
          <mw-farm-plans class="mt-4" />
        }
      } @else {
        <mw-state
          class="panel p-5"
          title="Todavía no hay parcelas"
          text="Añade la primera y dibuja su contorno sobre la foto aérea."
        >
          <mw-scene name="plots" />
        </mw-state>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las parcelas"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class PlotsSummaryPage {
  /** La pestaña del listado. La fija la ruta. */
  readonly onlyList = input(false);
  protected readonly tone = TONE;
  readonly from = input<string>();
  readonly to = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  protected readonly farm = inject(Farm);
  private readonly session = inject(Session);
  protected readonly tabs = PLOT_TABS;
  protected readonly top = TOP;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected readonly total = computed(() =>
    this.farm.area(this.farm.plots().reduce((sum, p) => sum + (p.areaHa ?? 0), 0)),
  );
  protected readonly cards = computed(() => {
    const shapes = new Map(
      this.farm.sites().flatMap((s) => s.scene.shapes.map((shape) => [shape.plot.id, shape] as const)),
    );
    const names = new Map(this.farm.sites().map((s) => [s.id, s.name]));
    return this.farm
      .plots()
      .map((p): ListItem => ({
        id: p.id,
        name: p.name,
        link: ['/campo/parcelas', p.id],
        detail: p.crop ?? 'Sin cultivo',
        ...(this.farm.many() && { more: names.get(p.farmId ?? 'none') ?? 'Sin finca' }),
        value: p.areaHa ? this.farm.area(p.areaHa) : '',
        art: shapes.has(p.id) ? { plot: shapes.get(p.id)! } : { land: coverOf(p), crops: [null] },
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  protected readonly sizes = computed(() =>
    this.farm
      .plots()
      .filter((p) => p.areaHa)
      .sort((a, b) => b.areaHa! - a.areaHa!)
      .slice(0, TOP)
      .map((p) => ({
        name: p.name,
        value: p.areaHa!,
        text: this.farm.area(p.areaHa),
        detail: p.crop ?? 'Sin cultivo',
      })),
  );
  protected readonly irrigation = computed(() =>
    areaBy(this.farm.plots(), (p) => (p.irrigation ? IRRIGATION_LABELS[p.irrigation] : 'Sin anotar')).map(
      (g) => ({
        name: g.name,
        value: g.areaHa,
        text: this.farm.area(g.areaHa),
        detail: `${num(g.plots)} ${g.plots === 1 ? 'parcela' : 'parcelas'}`,
      }),
    ),
  );
}
