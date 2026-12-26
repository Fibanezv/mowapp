import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FarmView } from '@mowapp/shared';
import { areaBy } from '../core/areas';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, num, todayIso } from '../core/format';
import { cents, within } from '../core/place';
import { live, Records } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { PlotDrawing } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FARM_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

/** Cada finca con todos sus datos. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-farms-detail',
  imports: [Archived, Icon, PageTitle, PlotDrawing, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Fincas</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived
          path="farms"
          to="/campo/fincas/detalle"
          label="Archivadas"
          back="Volver a las fincas"
          [open]="archived()"
        />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.farmForm()">
            <mw-icon name="plus" />Nueva finca
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Fincas" [tabs]="tabs" />
    @if (list.status() === 'error' || farm.board.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las fincas"
        action="Reintentar"
        (act)="list.reload(); farm.board.reload()"
      />
    } @else if (!list.hasValue() || !farm.data()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (archived()) {
      <section class="panel" aria-label="Fincas archivadas">
        <ul>
          @for (r of list.value(); track r.id) {
            <li
              class="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3 last:border-0"
            >
              <div class="min-w-0 flex-1 basis-64 leading-snug">
                <p class="font-medium">{{ r.name }}</p>
                @if (r.location) {
                  <p class="text-ink-2 text-sm">{{ r.location }}</p>
                }
              </div>
              @if (canEdit()) {
                <button class="btn btn-quiet" [attr.aria-label]="'Recuperar ' + r.name" (click)="restore(r)">
                  <mw-icon name="undo" [size]="18" />Recuperar
                </button>
              }
            </li>
          } @empty {
            <li class="p-5"><mw-state title="No hay nada archivado" /></li>
          }
        </ul>
      </section>
    } @else {
      <div class="grid gap-4">
        @for (r of rows(); track r.site.id) {
          <section
            class="panel grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
            [attr.aria-label]="r.site.name"
          >
            <div
              class="border-line flex h-44 items-center justify-center bg-(--land) p-4 max-lg:border-b lg:h-auto lg:min-h-64 lg:border-r"
              aria-hidden="true"
            >
              @if (r.site.scene.shapes.length) {
                <svg class="h-full max-h-72 w-full" [attr.viewBox]="'-1 -1 102 ' + (r.site.scene.height + 2)">
                  @for (shape of r.site.scene.shapes; track shape.plot.id) {
                    <g [mwPlot]="shape" [scale]="1.4" />
                  }
                </svg>
              } @else {
                <span class="text-ink-2">Sin parcelas dibujadas</span>
              }
            </div>
            <div class="min-w-0 p-4 sm:p-5">
              <header class="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div class="min-w-0 leading-snug">
                  <h2 class="title text-xl">
                    <a
                      class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                      [routerLink]="['/campo/fincas', r.site.id]"
                      >{{ r.site.name }}<mw-icon name="right" [size]="18"
                    /></a>
                  </h2>
                  @if (r.view?.location) {
                    <p class="text-ink-2">{{ r.view!.location }}</p>
                  }
                </div>
                @if (r.view; as view) {
                  @if (canEdit()) {
                    <div class="flex gap-2">
                      <button
                        class="btn btn-edit"
                        [attr.aria-label]="'Editar ' + view.name"
                        (click)="editors.farmForm(view)"
                      >
                        <mw-icon name="edit" [size]="18" />Editar
                      </button>
                      <button
                        class="btn btn-archive"
                        [attr.aria-label]="'Archivar ' + view.name"
                        (click)="archive(view)"
                      >
                        <mw-icon name="archive" [size]="18" />Archivar
                      </button>
                    </div>
                  }
                }
              </header>
              <dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                @for (f of r.facts; track f.label) {
                  <div>
                    <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                    <dd class="figure text-xl whitespace-nowrap">{{ f.text }}</dd>
                    @if (f.note) {
                      <dd class="text-sm" [class]="f.warn ? 'text-danger font-medium' : 'text-ink-2'">
                        {{ f.note }}
                      </dd>
                    }
                  </div>
                }
              </dl>
              <dl class="border-line mt-5 grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-[7rem_1fr]">
                @for (t of r.texts; track t.label) {
                  <div class="sm:contents">
                    <dt class="text-ink-2">{{ t.label }}</dt>
                    <dd class="whitespace-pre-line">{{ t.text }}</dd>
                  </div>
                }
              </dl>
              @if (r.site.plots.length) {
                <a
                  class="mt-3 -mb-2 inline-flex min-h-11 items-center gap-1 font-medium underline-offset-4 hover:underline"
                  [routerLink]="['/campo/fincas', r.site.id, 'parcelas']"
                  >Ver sus parcelas<mw-icon name="right" [size]="16"
                /></a>
              }
            </div>
          </section>
        }
        @if (!list.value().length) {
          <mw-state
            class="panel p-5"
            title="Todavía no hay fincas"
            text="Sirven para agrupar parcelas. Si solo tienes una explotación, no hacen falta."
            ><mw-scene name="plots"
          /></mw-state>
        }
      </div>
      @if (rows().length) {
        <p class="text-ink-2 mt-3 text-sm">
          {{
            year.failed()
              ? 'No se han podido cargar la cosecha, el trabajo, el riego, las ventas y los costes.'
              : 'Cosecha, trabajo, riego, ventas y costes de los últimos 12 meses.'
          }}
        </p>
      }
    }
  `,
})
export class FarmsDetailPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  protected readonly tabs = FARM_TABS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly list = live<FarmView[]>(() => `/api/v1/farms?archived=${this.archived()}`);
  protected readonly year = figures(() => lastYear(todayIso()));

  protected readonly rows = computed(() => {
    const views = this.list.hasValue() ? this.list.value() : [];
    // Sin ninguna finca no hay nada que detallar: las parcelas están en su página.
    if (!views.length) return [];
    const work = this.year.shown()?.work ?? [];
    return this.farm.sites().map((site) => {
      const own = within(work, { farmId: site.id });
      const money = this.money(site.id);
      const sum = (key: 'minutes' | 'liters' | 'harvestKg') => own.reduce((s, w) => s + w[key], 0);
      const view = views.find((v) => v.id === site.id) ?? null;
      const late = this.farm.late(site);
      const planted = site.plots.filter((p) => p.crop);
      const area = site.plots.reduce((s, p) => s + (p.areaHa ?? 0), 0);
      const crops = areaBy(planted, (p) => p.crop!).map((c) => `${c.name} (${this.farm.area(c.areaHa)})`);
      return {
        site,
        view,
        facts: [
          { label: 'Superficie', text: area ? this.farm.area(area) : '–' },
          { label: 'Parcelas', text: num(site.plots.length), note: `${planted.length} con cultivo` },
          {
            label: 'Tareas pendientes',
            text: num(this.farm.pending(site).length),
            note: late ? `${late} ${late === 1 ? 'atrasada' : 'atrasadas'}` : '',
            warn: true,
          },
          { label: 'Cosecha', text: this.amount(sum('harvestKg'), 'kg') },
          { label: 'Trabajo', text: this.amount(sum('minutes') / 60, 'h') },
          { label: 'Riego', text: this.amount(sum('liters') / 1000, 'm³') },
          ...money,
        ] as { label: string; text: string; note?: string; warn?: boolean }[],
        texts: [
          { label: 'Cultivos', text: crops.join(', ') || 'Ninguno' },
          { label: 'Parcelas', text: site.plots.map((p) => p.name).join(', ') || 'Ninguna' },
          ...(view?.notes ? [{ label: 'Notas', text: view.notes }] : []),
        ],
      };
    });
  });

  protected archive(r: FarmView) {
    return this.records.archive(`/farms/${r.id}`, r.name);
  }
  protected restore(r: FarmView) {
    return this.records.run('POST', `/farms/${r.id}/restore`, `Recuperado: ${r.name}`);
  }
  /** Ventas y costes, a quien puede verlo. */
  private money(farmId: string) {
    const { sales, costs } = this.year.shown() ?? {};
    const spent = within(costs ?? [], { farmId }).reduce((s, c) => s + c.cents, 0);
    return [
      ...(sales ? [{ label: 'Ventas', text: eur(cents(within(sales, { farmId }))) }] : []),
      ...(costs ? [{ label: 'Costes', text: eur(spent) }] : []),
    ];
  }
  private amount(value: number, unit: string) {
    if (!this.year.shown()) return this.year.failed() ? '–' : '…';
    return value ? `${num(value, 0)} ${unit}` : '–';
  }
}
