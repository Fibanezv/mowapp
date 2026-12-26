import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { FarmView, PlantingView, PlotView } from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { ListArtwork } from '../ui/list-art';
import { PlotPlan } from '../ui/plot-drawing';
import { Slides } from '../ui/slides';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { FarmPlan } from '../widgets/farm-plan';
import { Forecast } from '../widgets/forecast';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';
import { PlaceLists } from './place-lists';
import { lastDone } from './last-done';
import { FARM_PAGES, type PlacePageId } from './place-tabs';
import { PlantingList } from './planting-list';
import { Recent } from './recent';

/** Ficha de una finca, con todo lo suyo en pestañas. Se consulta y se corrige sin salir de ella. */
@Component({
  selector: 'mw-farm',
  imports: [
    CropTexture,
    FarmPlan,
    Forecast,
    Icon,
    ListArtwork,
    Metrics,
    PlaceLists,
    PlantingList,
    PlotPlan,
    Recent,
    RouterLink,
    Slides,
    State,
    Tabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/campo/fincas"
      ><mw-icon name="left" [size]="18" />Fincas</a
    >
    @if (site(); as s) {
      <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-3">
          <mw-list-art
            class="rounded-plot size-12 shrink-0"
            small
            [name]="farm.nameOf(s)"
            [art]="{ site: s }"
          />
          <div class="min-w-0">
            <h1 class="title text-2xl break-words">{{ farm.nameOf(s) }}</h1>
            <p class="text-ink-2">{{ subtitle() }}</p>
          </div>
        </div>
        @if (view(); as v) {
          @if (canEdit()) {
            <div class="flex gap-2">
              <button class="btn btn-edit" (click)="edit(v)">
                <mw-icon name="edit" [size]="18" />Editar finca
              </button>
              <button class="btn btn-archive" (click)="archive(v)">
                <mw-icon name="archive" [size]="18" />Archivar
              </button>
            </div>
          }
        }
      </header>
      <mw-tabs label="Ficha de la finca" [tabs]="tabs()" />

      @if (!ver()) {
        <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
          <section class="panel grid min-h-72 lg:min-h-96" aria-label="Plano de la finca">
            <mw-farm-plan [margin]="4" [site]="s" />
          </section>
          <section class="panel min-w-0 overflow-hidden" aria-label="Datos de la finca">
            <mw-slides class="h-full" label="Tiempo o datos" [names]="['Tiempo', 'Datos']">
              <mw-forecast class="px-5 pt-4 pb-4" [site]="s" />
              <div class="px-5 pt-2 pb-5">
                <dl class="text-sm">
                  @for (f of facts(); track f.label) {
                    <div class="border-line flex justify-between gap-4 border-b py-2.5">
                      <dt class="text-ink-2 shrink-0">{{ f.label }}</dt>
                      <dd class="min-w-0 text-right font-medium" [class.text-danger]="f.warn">
                        {{ f.text }}
                      </dd>
                    </div>
                  }
                </dl>
                @if (crops().length) {
                  <h2 class="mt-4 mb-2 text-sm font-semibold">Cultivos</h2>
                  <ul class="flex flex-col gap-2 text-sm">
                    @for (c of crops(); track c.name) {
                      <li class="flex items-center gap-2">
                        <mw-crop-texture
                          class="size-5 shrink-0 rounded-[4px]"
                          [crop]="c.crop"
                          [scale]="3.5"
                        />
                        <span class="min-w-0 flex-1">{{ c.name }}</span>
                        <span class="text-ink-2 tabular-nums">{{ farm.area(c.areaHa) }}</span>
                      </li>
                    }
                  </ul>
                }
                @if (view()?.notes; as notes) {
                  <h2 class="mt-4 mb-1 text-sm font-semibold">Notas</h2>
                  <p class="text-sm whitespace-pre-line">{{ notes }}</p>
                }
              </div>
            </mw-slides>
          </section>
        </div>
        @if (s.plots.length) {
          <mw-metrics
            class="mb-4"
            fixed
            [farmId]="s.id"
            [plotId]="plotId() ?? ''"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
          />
        }
        <mw-recent [place]="{ farmId: s.id }" [base]="base()" />
      }

      @switch (ver()) {
        @case ('parcelas') {
          <section aria-label="Parcelas de la finca">
            @if (canEdit()) {
              <p class="mb-4 flex justify-end">
                <a
                  class="btn btn-primary max-sm:w-full"
                  routerLink="/campo/parcelas/nueva"
                  [queryParams]="{ finca: s.id }"
                  ><mw-icon name="plus" />Nueva parcela</a
                >
              </p>
            }
            <ul class="panel" aria-label="Parcelas">
              @for (p of s.plots; track p.id) {
                <li
                  class="border-line grid grid-cols-[4.5rem_1fr] items-center gap-x-4 gap-y-3 border-b p-4 last:border-0 sm:grid-cols-[6rem_1fr_auto] sm:px-5"
                >
                  @if (farm.shapes().get(p.id); as shape) {
                    <mw-plot-plan class="h-14 sm:h-18" [shape]="shape" [scale]="2.4" />
                  } @else {
                    <span class="text-ink-2 grid h-14 place-items-center sm:h-18"
                      ><mw-icon name="plot"
                    /></span>
                  }
                  <div class="min-w-0 leading-snug">
                    <h2>
                      <a
                        class="-my-2 inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
                        [routerLink]="['/campo/parcelas', p.id]"
                        >{{ p.name }}</a
                      >
                    </h2>
                    <p>{{ [p.crop ?? 'Sin cultivo', p.variety].filter(yes).join(', ') }}</p>
                    <p class="text-ink-2 text-sm">{{ farm.about(p) }}</p>
                  </div>
                  @if (canEdit()) {
                    <div class="flex gap-2 max-sm:col-span-2">
                      <a
                        class="btn btn-edit"
                        [attr.aria-label]="'Editar ' + p.name"
                        [routerLink]="['/campo/parcelas', p.id, 'editar']"
                        [queryParams]="{ finca: s.id }"
                        ><mw-icon name="edit" [size]="18" />Editar</a
                      >
                      <button
                        class="btn btn-archive"
                        [attr.aria-label]="'Archivar ' + p.name"
                        (click)="archivePlot(p)"
                      >
                        <mw-icon name="archive" [size]="18" />Archivar
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="p-5">
                  <mw-state title="Esta finca no tiene parcelas" text="Añade la primera con su contorno." />
                </li>
              }
            </ul>
            @if (archivedPlots().length) {
              <h2 class="title mt-6 mb-3">Parcelas archivadas</h2>
              <ul class="panel" aria-label="Parcelas archivadas">
                @for (p of archivedPlots(); track p.id) {
                  <li
                    class="border-line flex min-h-14 flex-wrap items-center gap-3 border-b px-5 py-2 last:border-0"
                  >
                    <span class="flex-1 font-medium">{{ p.name }}</span>
                    @if (canEdit()) {
                      <button
                        class="btn btn-quiet"
                        [attr.aria-label]="'Recuperar ' + p.name"
                        (click)="restorePlot(p)"
                      >
                        <mw-icon name="undo" [size]="18" />Recuperar
                      </button>
                    }
                  </li>
                }
              </ul>
            }
          </section>
        }
        @case ('cultivos') {
          @if (plantings.status() === 'error') {
            <mw-state
              class="panel p-5"
              kind="error"
              title="No se han podido cargar los cultivos"
              action="Reintentar"
              (act)="plantings.reload()"
            />
          } @else {
            <div class="grid items-start gap-4 lg:grid-cols-2">
              @for (p of s.plots; track p.id) {
                <section class="panel p-5" [attr.aria-label]="'Cultivos de ' + p.name">
                  <mw-plantings
                    [title]="p.name"
                    [label]="'Añadir cultivo a ' + p.name"
                    [plotId]="p.id"
                    [list]="plantingsOf(p.id)"
                  />
                </section>
              } @empty {
                <mw-state
                  class="panel p-5 lg:col-span-2"
                  title="Esta finca no tiene parcelas"
                  text="Los cultivos se anotan en cada parcela."
                />
              }
            </div>
          }
        }
        @default {
          <mw-place-lists
            [farmId]="s.id"
            [plotId]="plot()"
            [ver]="ver()"
            [from]="from() ?? ''"
            [to]="to() ?? ''"
          />
        }
      }
    } @else if (farm.board.status() === 'error') {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se ha podido abrir esta finca"
        text="Comprueba la conexión y vuelve a intentarlo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else if (!farm.data() || farm.board.isLoading() || !old.hasValue()) {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state class="panel p-5" kind="loading" />
    } @else if (retired(); as v) {
      <h1 class="title mb-4 text-2xl">{{ v.name }}</h1>
      <div class="panel p-5">
        <mw-state title="Esta finca está archivada" text="Recupérala para volver a ver su ficha." />
        @if (canEdit()) {
          <button class="btn btn-primary mt-4" (click)="restore(v)">
            <mw-icon name="undo" [size]="18" />Recuperar
          </button>
        }
      </div>
    } @else {
      <h1 class="title mb-4 text-2xl">Finca</h1>
      <mw-state class="panel p-5" title="Esta finca no existe" text="Puede que se haya eliminado." />
    }
  `,
})
export class FarmPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<PlacePageId>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly yes = Boolean;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected readonly site = computed(() => this.farm.sites().find((s) => s.id === this.id()) ?? null);
  private readonly farms = live<FarmView[]>(() => '/api/v1/farms?archived=false');
  /** Sus datos. Las parcelas sin finca forman un grupo que no los tiene. */
  protected readonly view = computed(
    () => (this.farms.hasValue() ? this.farms.value() : []).find((f) => f.id === this.id()) ?? null,
  );
  /** Solo hace falta cuando no está entre las que se usan. */
  protected readonly old = live<FarmView[]>(() =>
    this.farm.data() && !this.site() ? '/api/v1/farms?archived=true' : undefined,
  );
  protected readonly retired = computed(
    () => (this.old.hasValue() ? this.old.value() : []).find((f) => f.id === this.id()) ?? null,
  );
  protected readonly base = computed(() => `/campo/fincas/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...FARM_PAGES.filter((p) => p.id !== 'resultado' || this.farm.seesResult()).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);
  protected readonly subtitle = computed(() =>
    [this.view()?.location, this.farm.size(this.site()!)].filter(Boolean).join(', '),
  );

  protected readonly crops = computed(() => {
    const plots = this.site()?.plots ?? [];
    return areaBy(plots, (p) => p.crop ?? 'Sin cultivo').map((g) => ({
      ...g,
      crop: plots.some((p) => p.crop === g.name) ? g.name : null,
    }));
  });
  private readonly done = lastDone(() => (this.site() && !this.ver() ? { farmId: this.id() } : null));
  protected readonly facts = computed(() => {
    const site = this.site()!;
    const pending = this.farm.pending(site).length;
    const late = this.farm.late(site);
    const irrigated = site.plots.filter((p) => p.irrigation && p.irrigation !== 'secano').length;
    const missing = (label: string, count: number) => ({ label, text: String(count), warn: false, count });
    const planted = site.plots.filter((p) => p.crop);
    return [
      {
        label: 'Parcelas con cultivo',
        text: `${planted.length} de ${site.plots.length}`,
        warn: false,
      },
      { label: 'Parcelas con riego', text: `${irrigated} de ${site.plots.length}`, warn: false },
      {
        label: 'Tareas pendientes',
        text: this.farm.tasksText(pending, late),
        warn: !!late,
      },
      ...[
        missing('Parcelas sin dibujar', site.plots.filter((p) => !p.ring.length).length),
        missing('Parcelas sin superficie', site.plots.filter((p) => !p.areaHa).length),
      ].filter((m) => m.count),
      ...this.done().map((d) => ({ ...d, warn: false })),
    ];
  });
  /** Parcela elegida en las listas, si es de esta finca. */
  protected readonly plot = computed(() =>
    this.site()?.plots.some((p) => p.id === this.plotId()) ? this.plotId()! : '',
  );
  protected readonly plantings = live<PlantingView[]>(() =>
    this.ver() === 'cultivos' ? '/api/v1/plantings' : undefined,
  );
  private readonly archivedList = live<PlotView[]>(() =>
    this.ver() === 'parcelas' ? '/api/v1/plots?archived=true' : undefined,
  );
  protected readonly archivedPlots = computed(() =>
    (this.archivedList.hasValue() ? this.archivedList.value() : []).filter(
      (p) => (p.farmId ?? 'none') === this.id(),
    ),
  );

  protected plantingsOf(plotId: string) {
    return this.plantings.hasValue() ? this.plantings.value().filter((p) => p.plotId === plotId) : null;
  }
  protected async edit(v: FarmView) {
    if (!(await this.editors.farmForm(v))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<FarmView[]>('/farms').catch(() => null);
    if (left && !left.some((f) => f.id === v.id)) await this.router.navigate(['/campo/fincas']);
  }
  protected async archive(v: FarmView) {
    if (await this.records.archive(`/farms/${v.id}`, v.name)) await this.router.navigate(['/campo/fincas']);
  }
  protected restore(v: FarmView) {
    return this.records.run('POST', `/farms/${v.id}/restore`, `Recuperado: ${v.name}`);
  }
  protected archivePlot(p: PlotView) {
    return this.records.archive(`/plots/${p.id}`, p.name);
  }
  protected restorePlot(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
}
