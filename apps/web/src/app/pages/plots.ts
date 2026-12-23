import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ACTIVITY_LABELS,
  type ActivityView,
  type FarmView,
  IRRIGATION_LABELS,
  type Page,
  PLANTING_LABELS,
  type PlantingView,
  type PlotView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { longDate, num } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { HoursWidget, IrrigationWidget } from '../widgets/charts';
import { FarmPlan } from '../widgets/farm-plan';
import { amount, summary } from './activity-text';
import { Editors } from './editors';

@Component({
  selector: 'mw-plots',
  imports: [FarmPlan, HoursWidget, Icon, IrrigationWidget, PlotPlan, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Parcelas</h1>
      @if (canEdit()) {
        <a class="btn btn-primary" routerLink="/campo/parcelas/nueva"><mw-icon name="plus" />Nueva parcela</a>
      }
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />
    @if (farm.data()) {
      @if (farms().length > 1 || archived().length) {
        <div class="mb-4 flex flex-wrap items-end gap-3">
          @if (farms().length > 1) {
            <label class="w-56"
              ><span class="mb-1 block text-sm font-semibold">Finca</span>
              <select class="field" (change)="chooseFarm($event)">
                <option value="">Todas</option>
                @for (f of farms(); track f.id) {
                  <option [value]="f.id" [selected]="f.id === farm.farmId()">{{ f.name }}</option>
                }
              </select>
            </label>
          }
          @if (archived().length) {
            <button
              class="btn btn-quiet"
              [attr.aria-expanded]="showArchived()"
              (click)="showArchived.set(!showArchived())"
            >
              Archivadas ({{ archived().length }})
            </button>
          }
        </div>
      }
      @if (showArchived() && archived().length) {
        <ul class="panel mb-4" aria-label="Parcelas archivadas">
          @for (p of archived(); track p.id) {
            <li
              class="border-line flex min-h-14 flex-wrap items-center gap-3 border-b px-4 py-2 last:border-0"
            >
              <span class="flex-1 font-medium">{{ p.name }}</span>
              <span class="text-ink-2 text-sm">{{ p.areaHa ? farm.area(p.areaHa) : 'Sin superficie' }}</span>
              @if (canEdit()) {
                <button class="btn btn-quiet" [attr.aria-label]="'Recuperar ' + p.name" (click)="restore(p)">
                  Recuperar
                </button>
              }
            </li>
          }
        </ul>
      }
      @if (!farm.plots().length) {
        <div class="panel p-5">
          <mw-state
            title="Todavía no hay parcelas"
            text="Añade la primera y dibuja su contorno sobre la foto aérea."
          >
            <mw-scene name="plots" />
          </mw-state>
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-[1fr_21rem]">
          <section class="panel" aria-label="Plano de la finca">
            <mw-farm-plan class="h-72 lg:h-[34rem]" />
          </section>
          <ul class="panel overflow-auto lg:h-[calc(34rem+2px)]" aria-label="Lista de parcelas">
            @for (p of farm.shown(); track p.id) {
              <li class="border-line border-b last:border-0">
                <button
                  class="flex min-h-[4.2rem] w-full items-center gap-3 px-4 py-2 text-left"
                  [class]="farm.plotId() === p.id ? 'bg-accent text-on-accent' : 'hover:bg-sunken'"
                  [attr.aria-pressed]="farm.plotId() === p.id"
                  (click)="farm.toggle(p.id)"
                >
                  @if (shapes().get(p.id); as s) {
                    <mw-plot-plan class="h-11 w-14" [shape]="s" [scale]="3" />
                  } @else {
                    <span class="text-ink-2 grid h-11 w-14 place-items-center"><mw-icon name="plots" /></span>
                  }
                  <span class="min-w-0 flex-1 leading-snug"
                    ><span class="block font-medium">{{ p.name }}</span
                    ><span class="text-sm opacity-80">{{ p.crop ?? 'Sin cultivo' }}</span></span
                  >
                  <span class="text-sm whitespace-nowrap tabular-nums">{{
                    p.areaHa ? farm.area(p.areaHa) : ''
                  }}</span>
                </button>
              </li>
            } @empty {
              <li class="p-5"><mw-state title="Esta finca no tiene parcelas" /></li>
            }
          </ul>
        </div>
      }
      @if (farm.plot(); as p) {
        <section class="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]" [attr.aria-label]="'Ficha de ' + p.name">
          <div class="panel p-5 lg:self-start">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="title text-xl">{{ p.name }}</h2>
              @if (canEdit()) {
                <div class="flex gap-2">
                  <a class="btn btn-quiet" [routerLink]="['/campo/parcelas', p.id]">Editar</a>
                  <button class="btn btn-quiet" (click)="archive(p)">Archivar</button>
                </div>
              }
            </div>
            @if (shapes().get(p.id); as s) {
              <mw-plot-plan class="my-4 h-64" [shape]="s" />
            } @else {
              <p class="text-ink-2 my-4">Sin dibujar en el mapa.</p>
            }
            <dl class="text-sm">
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-t py-2">
                  <dt class="text-ink-2">{{ f[0] }}</dt>
                  <dd class="text-right font-medium">{{ f[1] }}</dd>
                </div>
              }
            </dl>
            @if (p.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ p.notes }}</p>
            }
            @if (canEdit() && removable()) {
              <button class="btn text-danger mt-2 -ml-4" (click)="remove(p)">Eliminar parcela</button>
            }
          </div>
          <div class="grid content-start gap-4 md:grid-cols-2">
            <div class="panel p-5 md:col-span-2">
              <header class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
                <h2 class="title">Cultivos</h2>
                @if (canEdit()) {
                  <button class="btn btn-quiet" (click)="editors.planting(undefined, p.id)">
                    <mw-icon name="plus" [size]="18" />Añadir cultivo
                  </button>
                }
              </header>
              <ul>
                @for (c of crops(); track c.id) {
                  <li class="border-line flex min-h-14 items-center gap-3 border-t py-2">
                    <div class="min-w-0 flex-1 leading-snug">
                      <p class="font-medium">{{ c.crop }}{{ c.variety ? ', ' + c.variety : '' }}</p>
                      <p class="text-ink-2 text-sm">{{ plantingDetail(c) }}</p>
                    </div>
                    <span class="text-sm" [class]="c.status === 'active' ? 'font-semibold' : 'text-ink-2'">{{
                      plantingLabels[c.status]
                    }}</span>
                    @if (canEdit() && !c.locked) {
                      <button
                        class="btn btn-quiet btn-icon"
                        [attr.aria-label]="'Editar ' + c.crop"
                        (click)="editors.planting(c, p.id)"
                      >
                        <mw-icon name="edit" [size]="18" />
                      </button>
                    }
                  </li>
                } @empty {
                  @if (plantings.hasValue()) {
                    <li class="text-ink-2 border-line border-t py-3">Sin cultivos anotados.</li>
                  }
                }
              </ul>
            </div>
            <div class="panel p-5 md:col-span-2">
              <header class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
                <h2 class="title">Últimas labores</h2>
                @if (session.can('activities.register')) {
                  <button class="btn btn-quiet" (click)="editors.activity()">
                    <mw-icon name="plus" [size]="18" />Anotar labor
                  </button>
                }
              </header>
              <ol>
                @for (a of history(); track a.id) {
                  <li class="border-line grid grid-cols-[6.5rem_1fr_auto] gap-3 border-t py-2 text-sm">
                    <span class="text-ink-2 tabular-nums">{{ longDate(a.date) }}</span>
                    <span
                      ><span class="font-medium">{{ labels[a.kind] }}.</span>
                      {{ a.notes || a.inputs.length ? summary(a) : '' }}</span
                    >
                    <span class="tabular-nums">{{ amount(a) }}</span>
                  </li>
                } @empty {
                  @if (activities.hasValue()) {
                    <li class="text-ink-2 border-line border-t py-3">Sin labores anotadas.</li>
                  }
                }
              </ol>
              @if (total() > history().length) {
                <a
                  class="mt-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                  routerLink="/labores"
                  [queryParams]="{ plotId: p.id }"
                  >Ver las {{ num(total()) }} labores</a
                >
              }
            </div>
            <mw-hours />
            <mw-irrigation />
          </div>
        </section>
      } @else if (farm.plots().length) {
        <p class="text-ink-2 mt-4">Elige una parcela para ver su ficha.</p>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se han podido cargar las parcelas"
        text="Comprueba que el servidor está en marcha."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class PlotsPage {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  protected readonly tabs = FIELD_TABS;
  protected readonly labels = ACTIVITY_LABELS;
  protected readonly plantingLabels = PLANTING_LABELS;
  protected readonly longDate = longDate;
  protected readonly num = num;
  protected readonly amount = amount;
  protected readonly summary = summary;
  protected readonly showArchived = signal(false);
  protected readonly canEdit = computed(() => this.session.can('field.edit'));

  private readonly farmList = live<FarmView[]>(() => '/api/v1/farms');
  protected readonly farms = computed(() => (this.farmList.hasValue() ? this.farmList.value() : []));
  private readonly archivedList = live<PlotView[]>(() => '/api/v1/plots?archived=true');
  protected readonly archived = computed(() =>
    this.archivedList.hasValue() ? this.archivedList.value() : [],
  );
  private readonly query = (path: string) => {
    const id = this.farm.plot()?.id;
    return id ? `/api/v1/${path}plotId=${id}` : undefined;
  };
  protected readonly plantings = live<PlantingView[]>(() => this.query('plantings?'));
  protected readonly crops = computed(() => (this.plantings.hasValue() ? this.plantings.value() : []));
  protected readonly activities = live<Page<ActivityView>>(() => this.query('activities?pageSize=8&'));
  protected readonly history = computed(() =>
    this.activities.hasValue() ? this.activities.value().items : [],
  );
  protected readonly total = computed(() => (this.activities.hasValue() ? this.activities.value().total : 0));
  /** Solo se ofrece borrar lo que se creó por error y nunca se ha usado. */
  protected readonly removable = computed(
    () =>
      this.plantings.hasValue() &&
      this.activities.hasValue() &&
      !this.crops().length &&
      !this.total() &&
      !this.farm.tasks().length,
  );

  protected readonly shapes = computed(() => new Map(this.farm.scene().shapes.map((s) => [s.plot.id, s])));
  protected readonly facts = computed(() => {
    const p = this.farm.plot();
    if (!p) return [];
    const rows: [string, string | null | undefined][] = [
      ['Superficie', p.areaHa ? this.farm.area(p.areaHa, 2) : 'Sin anotar'],
      ['Finca', this.farms().find((f) => f.id === p.farmId)?.name],
      ['Riego', p.irrigation && IRRIGATION_LABELS[p.irrigation]],
      ['Suelo', p.soil],
      ['Referencia', p.reference],
      ['Lugar', p.location],
    ];
    return rows.filter(([, value]) => value);
  });

  constructor() {
    // El filtro de finca es solo de esta página: el panel siempre muestra todo.
    inject(DestroyRef).onDestroy(() => this.farm.farmId.set(''));
  }

  protected chooseFarm(event: Event) {
    this.farm.farmId.set((event.target as HTMLSelectElement).value);
    const plot = this.farm.plot();
    if (plot && !this.farm.shown().includes(plot)) this.farm.plotId.set(null);
  }
  protected plantingDetail(p: PlantingView) {
    return [
      p.campaign,
      p.plantedAt && `${p.status === 'planned' ? 'previsto para el' : 'desde el'} ${longDate(p.plantedAt)}`,
      p.finishedAt && `hasta el ${longDate(p.finishedAt)}`,
      p.plantCount && `${num(p.plantCount)} plantas`,
      p.spacing && `marco ${p.spacing}`,
    ]
      .filter(Boolean)
      .join(', ');
  }
  protected async archive(p: PlotView) {
    if (await this.records.archive(`/plots/${p.id}`, p.name)) this.farm.plotId.set(null);
  }
  protected restore(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
  protected async remove(p: PlotView) {
    if (await this.records.remove(`/plots/${p.id}`, `la parcela ${p.name}`)) this.farm.plotId.set(null);
  }
}
