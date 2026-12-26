import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CropView, PlantingView } from '@mowapp/shared';
import { areaOf } from '../core/areas';
import { Crops, plotsOf } from '../core/crops';
import { Farm } from '../core/farm';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { State } from '../ui/state';
import { Tabs } from '../ui/tabs';
import { Metrics } from '../widgets/metrics';
import { Editors } from './editors';
import { PlaceLists } from './place-lists';
import { CROP_PAGES, type PlacePageId } from './place-tabs';
import { PlantingList } from './planting-list';
import { Recent } from './recent';

/** Ficha de un cultivo, con las mismas piezas que la de una finca o una parcela. */
@Component({
  selector: 'mw-crop-page',
  imports: [CropTexture, Icon, Metrics, PlaceLists, PlantingList, PlotPlan, Recent, RouterLink, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/campo/cultivos"
      ><mw-icon name="left" [size]="18" />Cultivos</a
    >
    @if (crop(); as c) {
      <section [attr.aria-label]="'Ficha de ' + c.name">
        <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-crop-texture class="rounded-plot size-12 shrink-0" [crop]="c.name" [scale]="2.4" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ c.name }}</h1>
              <p class="text-ink-2">{{ subtitle() }}</p>
            </div>
          </div>
          @if (canEdit()) {
            <div class="flex gap-2">
              <button class="btn btn-edit" (click)="edit(c)">
                <mw-icon name="edit" [size]="18" />Editar cultivo
              </button>
              <button class="btn btn-archive" (click)="archive(c)">
                <mw-icon name="archive" [size]="18" />Archivar
              </button>
            </div>
          }
        </header>
        <mw-tabs label="Ficha del cultivo" [tabs]="tabs()" />

        @if (plantings.status() === 'error' && (!ver() || ver() === 'parcelas')) {
          <mw-state
            class="panel p-5"
            kind="error"
            title="No se han podido cargar sus parcelas"
            action="Reintentar"
            (act)="plantings.reload()"
          />
        } @else {
          @switch (ver()) {
            @case (undefined) {
              <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
                <section class="panel p-5" aria-label="Dónde está">
                  <h2 class="title mb-4">Dónde está</h2>
                  <ul class="grid grid-cols-2 gap-3" [class.sm:grid-cols-3]="plots().length > 2">
                    @for (p of plots(); track p.id) {
                      <li class="min-w-0">
                        <a
                          class="border-line rounded-plot group block overflow-hidden border"
                          [routerLink]="['/campo/parcelas', p.id]"
                        >
                          <span
                            class="relative flex h-32 items-center justify-center overflow-hidden bg-(--land) p-3 sm:h-48"
                          >
                            @if (farm.shapes().get(p.id); as shape) {
                              <mw-plot-plan class="h-full w-full" [shape]="shape" [scale]="1.4" />
                            } @else {
                              <mw-crop-texture class="absolute inset-0" [crop]="c.name" [design]="p.design" />
                              <span class="bg-surface text-ink-2 relative rounded-md px-2 py-1 text-sm"
                                >Sin dibujar</span
                              >
                            }
                          </span>
                          <span class="block px-3 py-2.5 leading-snug"
                            ><span class="block font-medium underline-offset-4 group-hover:underline">{{
                              p.name
                            }}</span
                            ><span class="text-ink-2 text-sm">{{
                              p.areaHa ? farm.area(p.areaHa) : 'Sin superficie'
                            }}</span></span
                          >
                        </a>
                      </li>
                    } @empty {
                      @if (plantings.hasValue()) {
                        <li class="col-span-full">
                          <mw-state
                            title="Ahora no está en ninguna parcela"
                            text="En la pestaña Parcelas se añade a una y se ve dónde ha estado."
                          />
                        </li>
                      }
                    }
                  </ul>
                </section>
                <section class="panel p-5" aria-label="Datos del cultivo">
                  <h2 class="title mb-2">Datos</h2>
                  <dl class="text-sm">
                    @for (f of facts(); track f.label) {
                      <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                        <dt class="text-ink-2 shrink-0">{{ f.label }}</dt>
                        <dd class="min-w-0 text-right font-medium break-words">{{ f.text }}</dd>
                      </div>
                    }
                  </dl>
                </section>
              </div>
              <mw-metrics
                class="mb-4"
                by="plot"
                [plots]="false"
                [cropId]="c.id"
                [farmId]="farmId() ?? ''"
                [from]="from() ?? ''"
                [to]="to() ?? ''"
              />
              <mw-recent [place]="{ cropId: c.id }" [plotIds]="plotIds()" [base]="base()" />
            }
            @case ('parcelas') {
              <mw-plantings
                class="panel p-5"
                title="Parcelas donde está o ha estado"
                [cropId]="c.id"
                [list]="history()"
              />
            }
            @default {
              <mw-place-lists
                [cropId]="c.id"
                [farmId]="farmId() ?? ''"
                [plotId]="plotId() ?? ''"
                [ver]="ver()"
                [from]="from() ?? ''"
                [to]="to() ?? ''"
              />
            }
          }
        }
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">{{ retired()?.name ?? 'Cultivo' }}</h1>
      @if (crops.resource.status() === 'error' || old.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir este cultivo"
          text="Comprueba la conexión y vuelve a intentarlo."
          action="Reintentar"
          (act)="crops.resource.reload(); old.reload()"
        />
      } @else if (!crops.resource.hasValue() || crops.resource.isLoading() || !old.hasValue()) {
        <mw-state class="panel p-5" kind="loading" />
      } @else if (retired(); as r) {
        <div class="panel p-5">
          <mw-state title="Este cultivo está archivado" text="Recupéralo para volver a ver su ficha." />
          @if (canEdit()) {
            <button class="btn btn-primary mt-4" (click)="restore(r)">
              <mw-icon name="undo" [size]="18" />Recuperar
            </button>
          }
        </div>
      } @else {
        <mw-state class="panel p-5" title="Este cultivo no existe" text="Puede que se haya eliminado." />
      }
    }
  `,
})
export class CropPage {
  readonly id = input.required<string>();
  /** Pestaña; sin ella, el resumen. */
  readonly ver = input<PlacePageId>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  protected readonly farm = inject(Farm);
  protected readonly crops = inject(Crops);
  private readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  protected readonly crop = computed(() => this.crops.list().find((c) => c.id === this.id()) ?? null);
  /** Solo hace falta cuando no está entre los que se usan. */
  protected readonly old = live<CropView[]>(() =>
    this.crops.resource.hasValue() && !this.crop() ? '/api/v1/crops?archived=true' : undefined,
  );
  protected readonly retired = computed(
    () => (this.old.hasValue() ? this.old.value() : []).find((c) => c.id === this.id()) ?? null,
  );
  protected readonly base = computed(() => `/campo/cultivos/${this.id()}`);
  protected readonly tabs = computed(() => [
    { path: this.base(), label: 'Resumen' },
    ...CROP_PAGES.filter((p) => p.id !== 'resultado' || this.farm.seesResult()).map((p) => ({
      path: `${this.base()}/${p.id}`,
      label: p.label,
    })),
  ]);

  protected readonly plantings = live<PlantingView[]>(() =>
    this.crop() ? `/api/v1/plantings?cropId=${this.id()}` : undefined,
  );
  /** Primero lo que hay en curso; después, lo previsto y lo terminado. */
  protected readonly history = computed(() => {
    if (!this.plantings.hasValue()) return null;
    const order = { active: 0, planned: 1, finished: 2 };
    return [...this.plantings.value()].sort((a, b) => order[a.status] - order[b.status]);
  });
  protected readonly plots = computed(() => plotsOf(this.id(), this.history() ?? [], this.farm.plots()));
  protected readonly plotIds = computed(() => this.plots().map((p) => p.id));
  protected readonly subtitle = computed(() => {
    const plots = this.plots();
    if (!plots.length) return this.crop()!.permanent ? 'Dura varios años' : 'De campaña';
    const area = areaOf(plots);
    const count = plots.length === 1 ? '1 parcela' : `${plots.length} parcelas`;
    return area ? `${count}, ${this.farm.area(area)}` : count;
  });
  protected readonly facts = computed(() => {
    const c = this.crop()!;
    const list = this.history() ?? [];
    const now = list.filter((p) => p.status === 'active');
    const count = (status: PlantingView['status']) => list.filter((p) => p.status === status).length;
    const plants = now.reduce((sum, p) => sum + (p.plantCount ?? 0), 0);
    const unique = (values: (string | null)[]) => [...new Set(values.filter(Boolean))].join(', ');
    const varieties = unique(now.map((p) => p.variety));
    return [
      { label: 'Duración', text: c.permanent ? 'Varios años' : 'Una campaña' },
      { label: 'Variedades', text: c.varieties.join(', ') },
      { label: 'Variedades en curso', text: varieties === c.varieties.join(', ') ? '' : varieties },
      { label: 'Campaña', text: unique(now.map((p) => p.campaign)) },
      { label: 'Plantas', text: plants ? plants.toLocaleString('es-ES') : '' },
      { label: 'Previsto', text: this.times(count('planned')) },
      { label: 'Terminado', text: this.times(count('finished')) },
    ].filter((f) => f.text);
  });

  private times(n: number) {
    return n ? `${n} ${n === 1 ? 'siembra o plantación' : 'siembras o plantaciones'}` : '';
  }
  protected async edit(c: CropView) {
    if (!(await this.editors.crop(c))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<CropView[]>('/crops').catch(() => null);
    if (left && !left.some((o) => o.id === c.id)) await this.router.navigate(['/campo/cultivos']);
  }
  protected async archive(c: CropView) {
    if (await this.records.archive(`/crops/${c.id}`, c.name)) await this.router.navigate(['/campo/cultivos']);
  }
  protected restore(c: CropView) {
    return this.records.run('POST', `/crops/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
}
