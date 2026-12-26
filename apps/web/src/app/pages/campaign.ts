import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CampaignView, PlantingView } from '@mowapp/shared';
import { areaOf } from '../core/areas';
import { datesOf } from '../core/campaigns';
import { Farm } from '../core/farm';
import { live, Records } from '../core/records';
import { readPeriod } from '../core/series';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { ListArtwork } from '../ui/list-art';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { Metrics } from '../widgets/metrics';
import { CampaignActions } from './campaign-actions';
import { CampaignProgress } from './campaign-progress';
import { Editors } from './editors';
import { PlaceLists } from './place-lists';
import { CAMPAIGN_PAGES, type PlacePageId } from './place-tabs';
import { PlantingList } from './planting-list';
import { Recent } from './recent';

/** Ficha de una campaña: sus siembras y todo lo hecho entre sus fechas. */
@Component({
  selector: 'mw-campaign',
  imports: [
    CampaignProgress,
    CropTexture,
    Icon,
    ListArtwork,
    Metrics,
    PlaceLists,
    PlantingList,
    Recent,
    RouterLink,
    State,
    Tabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/campo/campanas"
      ><mw-icon name="left" [size]="18" />Campañas</a
    >
    @if (campaign(); as c) {
      <section [attr.aria-label]="'Ficha de ' + c.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-list-art
              class="rounded-plot size-12 shrink-0"
              small
              [name]="c.name"
              [art]="{ land: c.design, crops: [cards()[0]?.crop ?? null] }"
            />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ c.name }}</h1>
              <p class="text-ink-2">{{ dates(c) }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (canEdit() && !c.closed) {
              <button class="btn btn-edit" (click)="edit(c)">
                <mw-icon name="edit" [size]="18" />Editar campaña
              </button>
              <button class="btn btn-quiet" (click)="actions.close(c)">Cerrar</button>
            }
            @if (c.closed && session.can('campaign.reopen')) {
              <button class="btn btn-quiet" (click)="actions.reopen(c)">
                <mw-icon name="undo" [size]="18" />Reabrir
              </button>
            }
          </div>
        </header>
        <mw-tabs label="Ficha de la campaña" [tabs]="tabs()" />

        @if ((!ver() || ver() === 'cultivos') && plantings.status() === 'error') {
          <mw-state
            class="panel p-5"
            kind="error"
            title="No se han podido cargar sus cultivos"
            action="Reintentar"
            (act)="plantings.reload()"
          />
        } @else if (ver() === 'cultivos') {
          <mw-plantings
            class="panel p-5"
            title="Cultivos de esta campaña"
            [campaign]="c"
            [list]="plantings.hasValue() ? plantings.value() : null"
          />
          <p class="text-ink-2 mt-3 text-sm">Los que duran varios años no son de ninguna campaña.</p>
        } @else {
          @if (!ver()) {
            <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
              <section class="panel p-5" aria-label="Lo sembrado">
                <h2 class="title mb-4">Lo sembrado</h2>
                <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  @for (p of cards(); track p.id) {
                    <li class="min-w-0">
                      <a
                        class="border-line rounded-plot group block h-full overflow-hidden border"
                        [routerLink]="['/campo/parcelas', p.plotId]"
                      >
                        <mw-crop-texture class="h-24 sm:h-28" [crop]="p.crop" [scale]="1.6" />
                        <span class="block px-3 py-2.5 leading-snug"
                          ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                            p.crop
                          }}</span
                          ><span class="text-ink-2 text-sm">{{ p.where }}</span></span
                        >
                      </a>
                    </li>
                  } @empty {
                    @if (plantings.hasValue()) {
                      <li class="col-span-full">
                        <mw-state
                          title="Todavía no hay nada en esta campaña"
                          text="Los cultivos se añaden en la pestaña Cultivos o en la ficha de cada parcela."
                        />
                      </li>
                    }
                  }
                </ul>
              </section>
              <section class="panel p-5" aria-label="Datos de la campaña">
                <h2 class="title mb-3">Datos</h2>
                <mw-campaign-progress [campaign]="c" />
                <dl class="mt-4 text-sm">
                  @for (f of facts(); track f.label) {
                    <div class="border-line flex justify-between gap-4 border-t py-2.5">
                      <dt class="text-ink-2 shrink-0">{{ f.label }}</dt>
                      <dd class="min-w-0 text-right font-medium">{{ f.text }}</dd>
                    </div>
                  }
                </dl>
              </section>
            </div>
          }
          @if (period(); as dates) {
            @if (!ver()) {
              <mw-metrics class="mb-4" [plots]="false" [farmId]="farmId() ?? ''" [campaign]="c" />
              <mw-recent [place]="{}" [dates]="dates" [base]="base()" />
            } @else {
              <mw-place-lists
                [dates]="dates"
                [farmId]="farmId() ?? ''"
                [plotId]="plotId() ?? ''"
                [ver]="ver()"
              />
            }
          } @else {
            <div class="panel p-5">
              <mw-state
                title="Faltan las fechas"
                text="Las labores, las cosechas y el resultado se cuentan entre dos fechas, con dos años como mucho."
              />
              @if (canEdit() && !c.closed) {
                <button class="btn btn-primary mt-4" (click)="edit(c)">Poner fechas</button>
              }
            </div>
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Campaña</h1>
      @if (list.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir esta campaña"
          text="Comprueba la conexión y vuelve a intentarlo."
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else {
        <mw-state class="panel p-5" title="Esta campaña no existe" text="Puede que se haya eliminado." />
      }
    }
  `,
})
export class CampaignPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<PlacePageId>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly actions = inject(CampaignActions);
  protected readonly session = inject(Session);
  private readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly dates = datesOf;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected readonly list = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly campaign = computed(
    () => (this.list.hasValue() ? this.list.value() : []).find((c) => c.id === this.id()) ?? null,
  );
  protected readonly period = computed(() =>
    readPeriod(this.campaign()?.startDate, this.campaign()?.endDate),
  );
  protected readonly base = computed(() => `/campo/campanas/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...CAMPAIGN_PAGES.filter((p) => p.id !== 'resultado' || this.farm.seesResult()).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);
  protected readonly plantings = live<PlantingView[]>(() =>
    this.campaign() ? `/api/v1/plantings?campaignId=${this.id()}` : undefined,
  );
  private readonly own = computed(() => (this.plantings.hasValue() ? this.plantings.value() : []));
  protected readonly cards = computed(() =>
    this.own().map((p) => {
      const ha = this.farm.plots().find((o) => o.id === p.plotId)?.areaHa;
      return { ...p, where: [p.plotName, ha && this.farm.area(ha)].filter(Boolean).join(', ') };
    }),
  );
  protected readonly facts = computed(() => {
    const own = this.own();
    const ids = new Set(own.map((p) => p.plotId));
    const area = areaOf(this.farm.plots().filter((p) => ids.has(p.id)));
    const count = (status: PlantingView['status']) => own.filter((p) => p.status === status).length;
    return [
      { label: 'Parcelas sembradas', text: ids.size ? String(ids.size) : '' },
      { label: 'Superficie', text: area ? this.farm.area(area) : '' },
      ...(['planned', 'active', 'finished'] as const).map((status, i) => ({
        label: ['Cultivos previstos', 'Cultivos en curso', 'Cultivos terminados'][i]!,
        text: count(status) ? String(count(status)) : '',
      })),
    ].filter((f) => f.text);
  });

  protected async edit(c: CampaignView) {
    if (!(await this.editors.campaign(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<CampaignView[]>('/campaigns').catch(() => null);
    if (left && !left.some((o) => o.id === c.id)) await this.router.navigate(['/campo/campanas']);
  }
}
