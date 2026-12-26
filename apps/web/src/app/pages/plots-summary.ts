import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IRRIGATION_LABELS, type PlotView } from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { dayDiff, num } from '../core/format';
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

/** Parcelas y avisos que se nombran; el resto está en el detalle. */
const TOP = 10;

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
            <mw-tile title="Superficie por riego"><mw-amounts [items]="irrigation()" /></mw-tile>
            @if (checks().length) {
              <mw-tile title="Por revisar">
                <ul>
                  @for (c of checks().slice(0, top); track c.plot.id) {
                    <li class="border-line border-t">
                      <a
                        class="group flex min-h-11 items-center justify-between gap-3 py-2"
                        [routerLink]="['/campo/parcelas', c.plot.id]"
                        ><span class="min-w-0 leading-snug"
                          ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                            c.plot.name
                          }}</span
                          ><span class="text-sm">
                            @if (c.late) {
                              <span class="text-danger font-medium">{{ c.late }}</span>{{
                                c.text ? ', ' : ''
                              }}
                            }
                            <span class="text-ink-2">{{ c.text }}</span></span
                          ></span
                        ><mw-icon class="text-ink-2" name="right" [size]="16"
                      /></a>
                    </li>
                  }
                </ul>
                @if (checks().length > top) {
                  <p class="text-ink-2 mt-2 text-sm">Y {{ checks().length - top }} más.</p>
                }
              </mw-tile>
            }
          </div>
        </div>
        <mw-farm-plans class="mt-4" />
        <mw-listing title="Listado de parcelas" label="Parcelas" [items]="cards()" />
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
        art: shapes.has(p.id) ? { plot: shapes.get(p.id)! } : { crops: [p.crop] },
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
  /** Las que tienen algo atrasado o por anotar; antes, las que más tareas atrasadas tienen. */
  protected readonly checks = computed(() => {
    const tasks = this.farm.data()?.tasks ?? [];
    const late = (p: PlotView) =>
      tasks.filter((t) => t.plotId === p.id && t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0).length;
    return this.farm
      .plots()
      .map((plot) => {
        const n = late(plot);
        const missing = [
          !plot.crop && 'sin cultivo',
          !plot.ring.length && 'sin dibujar',
          !plot.areaHa && 'sin superficie',
        ].filter(Boolean);
        return {
          plot,
          n,
          late: n ? `${n} ${n === 1 ? 'tarea atrasada' : 'tareas atrasadas'}` : '',
          text: n ? missing.join(', ') : missing.join(', ').replace(/^s/, 'S'),
        };
      })
      .filter((c) => c.n || c.text)
      .sort((a, b) => b.n - a.n || a.plot.name.localeCompare(b.plot.name));
  });
}
