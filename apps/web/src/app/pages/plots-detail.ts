import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { PlotView } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { dayDiff, eur, num, todayIso } from '../core/format';
import { cents, within } from '../core/place';
import { live, Records } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { PlotPlan } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { PLOT_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { PlacePicker } from '../widgets/place';
import { PageTitle } from '../shell/page-title';

interface Fact {
  label: string;
  text: string;
  note?: string;
}

/** Cada parcela con sus datos. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-plots-detail',
  imports: [CropTexture, Archived, Icon, PageTitle, PlacePicker, PlotPlan, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Parcelas</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived
          path="plots"
          to="/campo/parcelas/detalle"
          label="Archivadas"
          back="Volver a las parcelas"
          [open]="archived()"
        />
        @if (canEdit()) {
          <a class="btn btn-primary" routerLink="/campo/parcelas/nueva"
            ><mw-icon name="plus" />Nueva parcela</a
          >
        }
      </div>
    </header>
    <mw-tabs label="Parcelas" [tabs]="tabs" />
    @if (archived()) {
      <section class="panel" aria-label="Parcelas archivadas">
        @if (old.status() === 'error') {
          <mw-state
            class="p-5"
            kind="error"
            title="No se han podido cargar las archivadas"
            action="Reintentar"
            (act)="old.reload()"
          />
        } @else if (!old.hasValue()) {
          <mw-state class="p-5" kind="loading" />
        } @else {
          <ul>
            @for (p of old.value(); track p.id) {
              <li
                class="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3 last:border-0"
              >
                <div class="min-w-0 flex-1 basis-64 leading-snug">
                  <p class="font-medium">{{ p.name }}</p>
                  <p class="text-ink-2 text-sm">{{ farm.about(p) }}</p>
                </div>
                @if (canEdit()) {
                  <button
                    class="btn btn-quiet"
                    [attr.aria-label]="'Recuperar ' + p.name"
                    (click)="restore(p)"
                  >
                    <mw-icon name="undo" [size]="18" />Recuperar
                  </button>
                }
              </li>
            } @empty {
              <li class="p-5"><mw-state title="No hay nada archivado" /></li>
            }
          </ul>
        }
      </section>
    } @else if (farm.data()) {
      @if (farm.many()) {
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <mw-place bare [plots]="false" [farmId]="farmId() ?? ''" (changed)="filter($event.farmId)" />
        </div>
      }
      <ul class="grid gap-4 xl:grid-cols-2" aria-label="Lista de parcelas">
        @for (r of rows(); track r.plot.id) {
          <li class="panel grid min-w-0 overflow-hidden sm:grid-cols-[11rem_minmax(0,1fr)]">
            <div
              class="border-line relative flex h-40 items-center justify-center overflow-hidden bg-(--land) p-4 max-sm:border-b sm:h-auto sm:border-r"
              aria-hidden="true"
            >
              @if (farm.shapes().get(r.plot.id); as shape) {
                <mw-plot-plan class="h-full max-h-36 w-full" [shape]="shape" [scale]="1.6" />
              } @else {
                <mw-crop-texture class="absolute inset-0" [crop]="r.plot.crop" [design]="r.plot.design" />
                <span class="bg-surface text-ink-2 relative rounded-md px-2 py-1 text-sm">Sin dibujar</span>
              }
            </div>
            <div class="flex min-w-0 flex-col p-4 sm:p-5">
              <h2 class="title text-lg">
                <a
                  class="-my-2 inline-flex items-center gap-1 py-2 underline-offset-4 hover:underline"
                  [routerLink]="['/campo/parcelas', r.plot.id]"
                  >{{ r.plot.name }}<mw-icon name="right" [size]="18"
                /></a>
              </h2>
              <p>{{ r.crop }}</p>
              <p class="text-ink-2 text-sm">{{ r.about }}</p>
              <dl class="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                @for (f of r.facts; track f.label) {
                  <div>
                    <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                    <dd class="figure text-lg whitespace-nowrap">{{ f.text }}</dd>
                    @if (f.note) {
                      <dd class="text-danger text-sm font-medium">{{ f.note }}</dd>
                    }
                  </div>
                }
              </dl>
              @if (canEdit()) {
                <div class="mt-auto flex gap-2">
                  <a
                    class="btn btn-edit"
                    [attr.aria-label]="'Editar ' + r.plot.name"
                    [routerLink]="['/campo/parcelas', r.plot.id, 'editar']"
                    ><mw-icon name="edit" [size]="18" />Editar</a
                  >
                  <button
                    class="btn btn-archive"
                    [attr.aria-label]="'Archivar ' + r.plot.name"
                    (click)="archive(r.plot)"
                  >
                    <mw-icon name="archive" [size]="18" />Archivar
                  </button>
                </div>
              }
            </div>
          </li>
        } @empty {
          <li class="panel p-5 xl:col-span-2">
            <mw-state
              [title]="farm.plots().length ? 'Esta finca no tiene parcelas' : 'Todavía no hay parcelas'"
              text="Al añadir una se dibuja su contorno sobre la foto aérea."
            >
              @if (!farm.plots().length) {
                <mw-scene name="plots" />
              }
            </mw-state>
          </li>
        }
      </ul>
      @if (rows().length) {
        <p class="text-ink-2 mt-3 text-sm">
          {{
            year.failed()
              ? 'No se han podido cargar las cifras de los últimos 12 meses.'
              : 'Cifras de los últimos 12 meses.'
          }}
        </p>
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las parcelas"
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state class="panel p-5" kind="loading" />
    }
  `,
})
export class PlotsDetailPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  readonly farmId = input<string>();
  protected readonly farm = inject(Farm);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly tabs = PLOT_TABS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly year = figures(() => lastYear(todayIso()));
  protected readonly old = live<PlotView[]>(() =>
    this.archived() ? '/api/v1/plots?archived=true' : undefined,
  );

  protected readonly rows = computed(() => {
    const { work = [], sales, costs } = this.year.shown() ?? {};
    const tasks = this.farm.data()?.tasks ?? [];
    const sites = this.farm.sites();
    const chosen = sites.filter((s) => s.id === this.farmId());
    return (chosen.length ? chosen : sites).flatMap((site) =>
      site.plots.map((plot) => {
        const place = { plotId: plot.id };
        const own = within(work, place);
        const sum = (key: 'minutes' | 'liters' | 'harvestKg') => own.reduce((s, w) => s + w[key], 0);
        const pending = within(tasks, place).filter((t) => t.status !== 'done');
        const late = pending.filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
        const facts: Fact[] = [
          { label: 'Cosecha', text: this.amount(sum('harvestKg'), 'kg') },
          { label: 'Trabajo', text: this.amount(sum('minutes') / 60, 'h') },
          { label: 'Riego', text: this.amount(sum('liters') / 1000, 'm³') },
          ...(sales ? [{ label: 'Ventas', text: eur(cents(within(sales, place))) }] : []),
          ...(costs
            ? [{ label: 'Costes', text: eur(within(costs, place).reduce((s, c) => s + c.cents, 0)) }]
            : []),
          {
            label: 'Tareas',
            text: num(pending.length),
            note: late ? `${late} ${late === 1 ? 'atrasada' : 'atrasadas'}` : '',
          },
        ];
        return {
          plot,
          crop: [plot.crop ?? 'Sin cultivo', plot.variety].filter(Boolean).join(', '),
          about: [this.farm.many() && site.name, this.farm.about(plot)].filter(Boolean).join(', '),
          facts,
        };
      }),
    );
  });

  protected filter(farmId: string) {
    void this.router.navigate([], { queryParams: { farmId: farmId || null }, queryParamsHandling: 'merge' });
  }
  protected archive(p: PlotView) {
    return this.records.archive(`/plots/${p.id}`, p.name);
  }
  protected restore(p: PlotView) {
    return this.records.run('POST', `/plots/${p.id}/restore`, `Recuperada: ${p.name}`);
  }
  private amount(value: number, unit: string) {
    if (!this.year.shown()) return this.year.failed() ? '–' : '…';
    return value ? `${num(value, 0)} ${unit}` : '–';
  }
}
