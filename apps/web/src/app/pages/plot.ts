import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type ActivityView,
  IRRIGATION_LABELS,
  type Page,
  type PlantingView,
  type PlotView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { longDate } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { Slides } from '../ui/slides';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { Forecast } from '../widgets/forecast';
import { Metrics } from '../widgets/metrics';
import { PlaceLists } from './place-lists';
import { lastDone } from './last-done';
import { type PlacePageId, PLOT_PAGES } from './place-tabs';
import { PlantingList } from './planting-list';
import { Recent } from './recent';

/** Ficha de una parcela, con las mismas piezas que la de una finca. */
@Component({
  selector: 'mw-plot',
  imports: [
    Forecast,
    CropTexture,
    Icon,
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
      routerLink="/campo/parcelas"
      ><mw-icon name="left" [size]="18" />Parcelas</a
    >
    @if (plot(); as p) {
      <section [attr.aria-label]="'Ficha de ' + p.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-crop-texture
              class="rounded-plot size-12 shrink-0"
              [crop]="p.crop"
              [design]="p.design ?? p.cropDesign"
              [scale]="2.4"
            />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ p.name }}</h1>
              <p class="text-ink-2">
                @if (named(); as s) {
                  <a
                    class="-my-2.5 inline-flex min-h-11 items-center underline underline-offset-4"
                    [routerLink]="['/campo/fincas', s.id]"
                    >{{ s.name }}</a>,
                }
                {{
                  [p.crop ?? 'Sin cultivo', p.areaHa ? farm.area(p.areaHa, 2) : 'sin superficie'].join(', ')
                }}
              </p>
            </div>
          </div>
          @if (canEdit()) {
            <div class="flex gap-2">
              <a class="btn btn-edit" [routerLink]="base() + '/editar'">
                <mw-icon name="edit" [size]="18" />Editar parcela
              </a>
              <button class="btn btn-archive" (click)="archive(p)">
                <mw-icon name="archive" [size]="18" />Archivar
              </button>
            </div>
          }
        </header>
        <mw-tabs label="Ficha de la parcela" [tabs]="tabs()" />

        @switch (ver()) {
          @case (undefined) {
            <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
              <div class="panel flex h-72 items-center justify-center bg-(--land) p-6 lg:h-auto lg:min-h-96">
                @if (farm.shapes().get(p.id); as shape) {
                  <mw-plot-plan class="h-full max-h-[26rem] w-full" [shape]="shape" />
                } @else {
                  <mw-state
                    title="Sin dibujar en el mapa"
                    text="Al dibujar su contorno aparecerán su plano y el tiempo."
                  />
                }
              </div>
              <section class="panel min-w-0 overflow-hidden" aria-label="Datos de la parcela">
                <mw-slides class="h-full" label="Tiempo o datos" [names]="['Tiempo', 'Datos']">
                  <mw-forecast class="px-5 pt-4 pb-4" [site]="spot()!" />
                  <div class="flex flex-col px-5 pt-2 pb-5">
                    <dl class="text-sm">
                      @for (f of facts(); track f.label) {
                        <div class="border-line flex justify-between gap-4 border-b py-2.5">
                          <dt class="text-ink-2 shrink-0">{{ f.label }}</dt>
                          <dd class="min-w-0 text-right font-medium break-words" [class.text-danger]="f.warn">
                            {{ f.text }}
                          </dd>
                        </div>
                      }
                    </dl>
                    @if (p.notes) {
                      <h2 class="mt-4 mb-1 text-sm font-semibold">Notas</h2>
                      <p class="text-sm whitespace-pre-line">{{ p.notes }}</p>
                    }
                    @if (removable()) {
                      <button class="btn btn-danger mt-2 self-start" (click)="remove(p)">
                        <mw-icon name="trash" [size]="18" />Eliminar parcela
                      </button>
                    }
                  </div>
                </mw-slides>
              </section>
            </div>
            <mw-metrics
              class="mb-4"
              fixed
              [plots]="false"
              [plotId]="p.id"
              [from]="from() ?? ''"
              [to]="to() ?? ''"
            />
            <mw-recent [place]="{ plotId: p.id }" [base]="base()" />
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
              <mw-plantings
                class="panel p-5"
                title="Lo plantado en esta parcela"
                [plotId]="p.id"
                [list]="plantings.hasValue() ? plantings.value() : null"
              />
            }
          }
          @default {
            <mw-place-lists [plotId]="p.id" [ver]="ver()" [from]="from() ?? ''" [to]="to() ?? ''" />
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">{{ retired()?.name ?? 'Parcela' }}</h1>
      @if (farm.board.status() === 'error' || old.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir esta parcela"
          text="Comprueba la conexión y vuelve a intentarlo."
          action="Reintentar"
          (act)="farm.board.reload(); old.reload()"
        />
      } @else if (!farm.data() || farm.board.isLoading() || !old.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else if (retired(); as r) {
        <div class="panel p-5">
          <mw-state title="Esta parcela está archivada" text="Recupérala para volver a ver su ficha." />
          @if (canEdit()) {
            <button class="btn btn-primary mt-4" (click)="restore(r)">
              <mw-icon name="undo" [size]="18" />Recuperar
            </button>
          }
        </div>
      } @else {
        <mw-state class="panel p-5" title="Esta parcela no existe" text="Puede que se haya eliminado." />
      }
    }
  `,
})
export class PlotPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<PlacePageId>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected readonly plot = computed(() => this.farm.plots().find((p) => p.id === this.id()) ?? null);
  private readonly site = computed(() => {
    const plot = this.plot();
    return (plot && this.farm.sites().find((s) => s.plots.includes(plot))) ?? null;
  });
  /** Su finca, si está en alguna. */
  protected readonly named = computed(() => (this.site()?.id === 'none' ? null : this.site()));
  /** Solo ella, para pedir su tiempo y no el de la finca. */
  protected readonly spot = computed(() => {
    const [site, plot] = [this.site(), this.plot()];
    return site && plot && { ...site, plots: [plot] };
  });
  /** Solo hace falta cuando no está entre las que se usan. */
  protected readonly old = live<PlotView[]>(() =>
    this.farm.data() && !this.plot() ? '/api/v1/plots?archived=true' : undefined,
  );
  protected readonly retired = computed(
    () => (this.old.hasValue() ? this.old.value() : []).find((p) => p.id === this.id()) ?? null,
  );
  protected readonly base = computed(() => `/campo/parcelas/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...PLOT_PAGES.filter((p) => p.id !== 'resultado' || this.farm.seesResult()).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);

  protected readonly plantings = live<PlantingView[]>(() =>
    this.plot() ? `/api/v1/plantings?plotId=${this.id()}` : undefined,
  );
  private readonly activities = live<Page<ActivityView>>(() =>
    this.plot() && this.canEdit() ? `/api/v1/activities?pageSize=1&plotId=${this.id()}` : undefined,
  );
  private readonly tasks = computed(() =>
    (this.farm.data()?.tasks ?? []).filter((t) => t.plotId === this.id()),
  );
  /** Solo se ofrece borrar lo que se creó por error y nunca se ha usado. */
  protected readonly removable = computed(
    () =>
      this.canEdit() &&
      this.plantings.hasValue() &&
      this.activities.hasValue() &&
      !this.plantings.value().length &&
      !this.activities.value().total &&
      !this.tasks().length,
  );
  private readonly done = lastDone(() => (this.plot() && !this.ver() ? { plotId: this.id() } : null));
  protected readonly facts = computed(() => {
    const p = this.plot()!;
    const current = (this.plantings.hasValue() ? this.plantings.value() : []).filter(
      (c) => c.status === 'active',
    );
    const pending = this.farm.pending(this.spot()!, p.id);
    const late = this.farm.late(this.spot()!, p.id);
    const rows: { label: string; text: string | null; warn?: boolean }[] = [
      ...current.map((c) => ({
        label: 'En curso',
        text: [c.crop, c.variety, c.plantedAt && `desde el ${longDate(c.plantedAt)}`]
          .filter(Boolean)
          .join(', '),
      })),
      { label: 'Superficie', text: p.areaHa ? this.farm.area(p.areaHa, 2) : null },
      { label: 'Riego', text: p.irrigation && IRRIGATION_LABELS[p.irrigation] },
      { label: 'Suelo', text: p.soil },
      { label: 'Referencia', text: p.reference },
      { label: 'Lugar', text: p.location },
      {
        label: 'Tareas pendientes',
        text: this.farm.tasksText(pending.length, late),
        warn: !!late,
      },
      ...this.done(),
    ];
    return rows.filter((r) => r.text);
  });

  constructor() {
    // Los formularios que se abran desde aquí, también con el buscador, parten de esta parcela.
    effect(() => this.farm.plotId.set(this.plot()?.id ?? null));
    inject(DestroyRef).onDestroy(() => this.farm.plotId.set(null));
  }

  protected async archive(p: PlotView) {
    if (await this.records.archive(`/plots/${p.id}`, p.name)) await this.router.navigate(['/campo/parcelas']);
  }
  protected restore(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
  protected async remove(p: PlotView) {
    if (await this.records.remove(`/plots/${p.id}`, `la parcela ${p.name}`))
      await this.router.navigate(['/campo/parcelas']);
  }
}
