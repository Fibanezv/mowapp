import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CampaignView, PlantingView } from '@mowapp/shared';
import { currentCampaign } from '../core/areas';
import { datesOf, sown, stateOf } from '../core/campaigns';
import { Farm } from '../core/farm';
import { dayDiff, longDate, todayIso } from '../core/format';
import { live } from '../core/records';
import { readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CAMPAIGN_TABS, Tabs } from '../ui/tabs';
import { Tile } from '../ui/tile';
import { CropStrip } from '../widgets/crop-strip';
import { CampaignComparison } from './campaign-comparison';
import { CampaignProgress } from './campaign-progress';
import { Editors } from './editors';

/** Avisos que se enseñan de una vez. */
const TOP = 6;

/** Las campañas de un vistazo: la actual, lo que ha dado cada una y lo que falta por anotar. */
@Component({
  selector: 'mw-campaigns-summary',
  imports: [CampaignComparison, CampaignProgress, CropStrip, Icon, RouterLink, Scene, State, Tabs, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Campañas</h1>
      @if (canEdit()) {
        <button class="btn btn-primary" (click)="editors.campaign()">
          <mw-icon name="plus" />Nueva campaña
        </button>
      }
    </header>
    <mw-tabs label="Campañas" [tabs]="tabs" />
    @if (failed()) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las campañas"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="list.reload(); plantings.reload(); farm.board.reload()"
      />
    } @else if (!ready()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (!list.value()!.length) {
      <mw-state
        class="panel p-5"
        title="Todavía no hay campañas"
        text="Agrupan las siembras de cada año agrícola y permiten compararlas."
      >
        <mw-scene name="plots" />
      </mw-state>
    } @else {
      <div class="mb-6 grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
        <section class="panel h-full p-5" aria-label="Campaña actual">
          @if (current(); as c) {
            <h2 class="title text-lg">
              <a
                class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                [routerLink]="['/campo/campanas', c.id]"
                >{{ c.name }}<mw-icon name="right" [size]="18"
              /></a>
            </h2>
            <p class="text-ink-2 mb-4 text-sm">{{ dates(c) }}</p>
            <mw-campaign-progress [campaign]="c" />
            <h3 class="mt-6 mb-3 text-sm font-semibold">Lo sembrado</h3>
            @if (crops().length) {
              <mw-crop-strip [crops]="crops()" />
            } @else {
              <p class="text-ink-2">Todavía no hay nada en esta campaña.</p>
            }
          } @else {
            <mw-state
              title="No hay ninguna campaña abierta"
              text="Crea una para anotar las próximas siembras."
            />
          }
        </section>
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
      @if (compared().length) {
        <mw-campaign-comparison
          [campaigns]="compared()"
          [farmId]="farmId() ?? ''"
          [plotId]="plotId() ?? ''"
          [cropId]="cropId() ?? ''"
        />
      } @else {
        <p class="panel p-5">
          Para comparar campañas hacen falta sus dos fechas, con dos años como mucho entre ellas.
        </p>
      }
    }
  `,
})
export class CampaignsSummaryPage {
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly cropId = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = CAMPAIGN_TABS;
  protected readonly top = TOP;
  protected readonly dates = datesOf;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly list = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly plantings = live<PlantingView[]>(() => '/api/v1/plantings');

  protected readonly ready = computed(
    () => this.list.hasValue() && this.plantings.hasValue() && !!this.farm.data(),
  );
  protected readonly failed = computed(
    () => !this.ready() && [this.list, this.plantings, this.farm.board].some((r) => r.status() === 'error'),
  );
  private readonly all = computed(() => (this.list.hasValue() ? this.list.value() : []));
  protected readonly current = computed(() => currentCampaign(this.all(), todayIso()));
  protected readonly crops = computed(() =>
    sown(
      this.plantings.value()!.filter((p) => p.campaignId === this.current()?.id),
      this.farm.plots(),
    ),
  );

  /** Se comparan las que tienen fechas y ya han empezado. */
  protected readonly compared = computed(() =>
    this.all().filter((c) => readPeriod(c.startDate, c.endDate) && c.startDate! <= todayIso()),
  );

  protected readonly checks = computed(() => {
    const today = todayIso();
    const plantings = this.plantings.value()!;
    const link = (id: string, tab = '') => `/campo/campanas/${id}${tab}`;
    return [
      ...this.all()
        .filter((c) => stateOf(c, today).warn)
        .map((c) => ({
          id: c.id,
          name: c.name,
          text: stateOf(c, today).label,
          link: link(c.id),
          warn: true,
        })),
      ...plantings
        .filter((p) => p.campaignId && p.status === 'planned' && p.plantedAt && dayDiff(p.plantedAt) < 0)
        .map((p) => ({
          id: p.id,
          name: `${p.crop} en ${p.plotName}`,
          text: `Previsto para el ${longDate(p.plantedAt!)}`,
          link: link(p.campaignId!, '/cultivos'),
          warn: true,
        })),
      ...plantings
        .filter((p) => p.locked && p.status === 'active')
        .map((p) => ({
          id: p.id,
          name: `${p.crop} en ${p.plotName}`,
          text: `En curso, con ${p.campaign} cerrada`,
          link: link(p.campaignId!, '/cultivos'),
          warn: false,
        })),
      ...plantings
        .filter((p) => !p.permanent && !p.campaignId && p.status !== 'finished')
        .map((p) => ({
          id: p.id,
          name: `${p.crop} en ${p.plotName}`,
          text: 'Sin campaña',
          link: `/campo/parcelas/${p.plotId}/cultivos`,
          warn: false,
        })),
    ];
  });
}
