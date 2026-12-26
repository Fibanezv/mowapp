import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CropView, PlantingView } from '@mowapp/shared';
import { areaOf } from '../core/areas';
import { plotsOf } from '../core/crops';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, num, todayIso } from '../core/format';
import { cents, within } from '../core/place';
import { live, Records } from '../core/records';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CROP_TABS, Tabs } from '../ui/tabs';
import { Archived } from '../widgets/archived';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

/** Cada cultivo con sus datos. Aquí se editan y se archivan. */
@Component({
  selector: 'mw-crops-detail',
  imports: [Archived, CropTexture, Icon, PageTitle, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Cultivos</h1>
      <div class="flex flex-wrap gap-2">
        <mw-archived
          path="crops"
          to="/campo/cultivos/detalle"
          back="Volver a los cultivos"
          [open]="archived()"
        />
        @if (canEdit()) {
          <button class="btn btn-primary" (click)="editors.crop()">
            <mw-icon name="plus" />Nuevo cultivo
          </button>
        }
      </div>
    </header>
    <mw-tabs label="Cultivos" [tabs]="tabs" />
    @if (list.status() === 'error' || (!archived() && plantings.status() === 'error')) {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los cultivos"
        action="Reintentar"
        (act)="list.reload(); plantings.reload()"
      />
    } @else if (!list.hasValue() || (!archived() && (!plantings.hasValue() || !farm.data()))) {
      <mw-state class="panel p-5" kind="loading" />
    } @else if (archived()) {
      <ul class="panel" aria-label="Cultivos archivados">
        @for (c of list.value(); track c.id) {
          <li
            class="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3 last:border-0"
          >
            <div class="min-w-0 flex-1 basis-64 leading-snug">
              <p class="font-medium">{{ c.name }}</p>
              <p class="text-ink-2 text-sm">{{ kind(c) }}</p>
            </div>
            @if (canEdit()) {
              <button class="btn btn-quiet" [attr.aria-label]="'Recuperar ' + c.name" (click)="restore(c)">
                <mw-icon name="undo" [size]="18" />Recuperar
              </button>
            }
          </li>
        } @empty {
          <li class="p-5"><mw-state title="No hay nada archivado" /></li>
        }
      </ul>
    } @else {
      <ul class="grid gap-4 xl:grid-cols-2" aria-label="Lista de cultivos">
        @for (r of rows(); track r.crop.id) {
          <li class="panel grid min-w-0 overflow-hidden sm:grid-cols-[9rem_minmax(0,1fr)]">
            <mw-crop-texture class="h-24 sm:h-full" [crop]="r.crop.name" [scale]="1.6" />
            <div class="flex min-w-0 flex-col p-4 sm:p-5">
              <h2 class="title text-lg">
                <a
                  class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
                  [routerLink]="['/campo/cultivos', r.crop.id]"
                  >{{ r.crop.name }}<mw-icon name="right" [size]="18"
                /></a>
              </h2>
              <p>{{ r.where }}</p>
              <p class="text-ink-2 text-sm">{{ kind(r.crop) }}</p>
              @if (r.crop.varieties.length) {
                <p class="text-ink-2 text-sm">{{ r.crop.varieties.join(', ') }}</p>
              }
              <dl class="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                @for (f of r.facts; track f.label) {
                  <div>
                    <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                    <dd class="figure text-lg whitespace-nowrap">{{ f.text }}</dd>
                  </div>
                }
              </dl>
              @if (canEdit()) {
                <div class="mt-auto flex gap-2">
                  <button
                    class="btn btn-edit"
                    [attr.aria-label]="'Editar ' + r.crop.name"
                    (click)="editors.crop(r.crop)"
                  >
                    <mw-icon name="edit" [size]="18" />Editar
                  </button>
                  <button
                    class="btn btn-archive"
                    [attr.aria-label]="'Archivar ' + r.crop.name"
                    (click)="archive(r.crop)"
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
              title="Todavía no hay cultivos"
              text="Añade los que tengas, con sus variedades, y podrás elegirlos en cada parcela."
              ><mw-scene name="plots"
            /></mw-state>
          </li>
        }
      </ul>
      @if (rows().length) {
        <p class="text-ink-2 mt-3 max-w-prose text-sm">
          {{
            year.failed()
              ? 'No se han podido cargar las cifras de los últimos 12 meses.'
              : 'Cifras de los últimos 12 meses. El rendimiento reparte la cosecha entre la superficie de las parcelas de donde salió.'
          }}
        </p>
      }
    }
  `,
})
export class CropsDetailPage {
  /** Con `?archivados=1` se ve lo archivado. */
  readonly archivados = input<string>();
  protected readonly archived = computed(() => !!this.archivados());
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  protected readonly tabs = CROP_TABS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly year = figures(() => lastYear(todayIso()));
  protected readonly list = live<CropView[]>(() => `/api/v1/crops?archived=${this.archived()}`);
  protected readonly plantings = live<PlantingView[]>(() => '/api/v1/plantings');

  protected readonly rows = computed(() => {
    if (!this.list.hasValue() || !this.plantings.hasValue()) return [];
    const { work = [], sales, costs } = this.year.shown() ?? {};
    const all = this.farm.plots();
    return this.list.value().map((crop) => {
      const place = { cropId: crop.id };
      const plots = plotsOf(crop.id, this.plantings.value()!, all);
      const area = areaOf(plots);
      const own = within(work, place);
      const kg = (rows: typeof own) => rows.reduce((s, w) => s + w.harvestKg, 0);
      const sum = (key: 'minutes' | 'liters') => own.reduce((s, w) => s + w[key], 0);
      // Solo cuenta lo que salió de una parcela con superficie: lo demás subiría el rendimiento.
      const cut = all.filter((p) => p.areaHa && kg(within(own, { plotId: p.id })) > 0);
      const harvested = cut.reduce((s, p) => s + kg(within(own, { plotId: p.id })), 0);
      return {
        crop,
        where:
          [...plots.map((p) => p.name), area && this.farm.area(area)].filter(Boolean).join(', ') ||
          'No está en ninguna parcela',
        facts: [
          { label: 'Cosecha', text: this.amount(kg(own), 'kg') },
          {
            label: 'Rendimiento',
            text: harvested ? this.farm.perArea(harvested, areaOf(cut)) : this.amount(0, ''),
          },
          { label: 'Trabajo', text: this.amount(sum('minutes') / 60, 'h') },
          { label: 'Riego', text: this.amount(sum('liters') / 1000, 'm³') },
          ...(sales ? [{ label: 'Ventas', text: eur(cents(within(sales, place))) }] : []),
          ...(costs
            ? [{ label: 'Costes', text: eur(within(costs, place).reduce((s, c) => s + c.cents, 0)) }]
            : []),
        ],
      };
    });
  });

  protected kind(c: CropView) {
    const uses = c.plantings === 1 ? '1 siembra o plantación' : `${c.plantings} siembras o plantaciones`;
    return `${c.permanent ? 'Dura varios años' : 'De campaña'}, ${uses}`;
  }
  protected archive(c: CropView) {
    return this.records.archive(`/crops/${c.id}`, c.name);
  }
  protected restore(c: CropView) {
    return this.records.run('POST', `/crops/${c.id}/restore`, `Recuperado: ${c.name}`);
  }
  private amount(value: number, unit: string) {
    if (!this.year.shown()) return this.year.failed() ? '–' : '…';
    return value ? `${num(value, 0)} ${unit}` : '–';
  }
}
