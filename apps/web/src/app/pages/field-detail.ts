import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  type ActivityKind,
  type CampaignView,
  type CropView,
  type FarmView,
  type HarvestTotal,
  type Page,
  type PlantingView,
  type PlotView,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, longDate, num, todayIso } from '../core/format';
import { cents, within } from '../core/place';
import { live } from '../core/records';
import { lastYear } from '../core/series';
import { type Column, DataTable, whole } from '../ui/data-table';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { PageTitle } from '../shell/page-title';

interface PlotRow {
  plot: PlotView;
  minutes: number;
  liters: number;
  harvestKg: number;
  earned: number;
  spent: number;
  tasks: number;
}
interface CropRow {
  crop: CropView;
  plots: PlotView[];
}
interface WorkRow {
  kind: ActivityKind;
  count: number;
  plots: number;
  minutes: number;
  liters: number;
}
interface CampaignRow {
  campaign: CampaignView;
  plantings: PlantingView[];
}

const NONE = '–';

/** Todo lo de Campo en una página: cada finca con sus parcelas, los cultivos, las campañas, las cosechas y las labores. */
@Component({
  selector: 'mw-field-detail',
  imports: [DataTable, PageTitle, RouterLink, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 items-center">
      <h1 mwTitle>Campo</h1>
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />

    <section class="mb-8" aria-labelledby="detalle-fincas">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-fincas" class="title text-lg">Fincas y parcelas</h2>
        <p class="flex gap-4">
          <a class="more" routerLink="/campo/fincas">Ver fincas</a>
          <a class="more" routerLink="/campo/parcelas">Ver parcelas</a>
        </p>
      </header>
      @if (farm.data()) {
        <div class="grid gap-4">
          @for (g of groups(); track g.site.id) {
            <section class="panel" [attr.aria-label]="farm.nameOf(g.site)">
              <header class="border-line flex flex-wrap items-baseline justify-between gap-x-6 border-b p-4">
                <h3 class="title">
                  <a
                    class="-my-2.5 inline-block py-2.5 underline-offset-4 hover:underline"
                    [routerLink]="['/campo/fincas', g.site.id]"
                    >{{ farm.nameOf(g.site) }}</a
                  >
                </h3>
                <p class="text-ink-2 text-sm">{{ g.detail }}</p>
              </header>
              @if (g.page.items.length) {
                <mw-table
                  [file]="'Parcelas de ' + farm.nameOf(g.site)"
                  [caption]="'Parcelas de ' + farm.nameOf(g.site)"
                  [columns]="plotColumns()"
                  [page]="g.page"
                  [paged]="false"
                  [editable]="always"
                  openLabel="Ver la ficha"
                  (edit)="open($event)"
                />
              } @else {
                <p class="text-ink-2 p-4">Sin parcelas</p>
              }
            </section>
          } @empty {
            <mw-state
              class="panel p-5"
              title="Todavía no hay parcelas"
              text="Añade la primera y dibuja su contorno sobre la foto aérea."
            >
              <mw-scene name="plots" />
            </mw-state>
          }
        </div>
        @if (groups().length) {
          <p class="text-ink-2 mt-2 text-sm">
            @if (year.failed()) {
              No se han podido cargar el trabajo, el riego, la cosecha, las ventas y los costes.
            } @else {
              Trabajo, riego, cosecha, ventas y costes de los últimos 12 meses.
            }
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
    </section>

    <section class="mb-8" aria-labelledby="detalle-cultivos">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-cultivos" class="title text-lg">Cultivos</h2>
        <a class="more" routerLink="/campo/cultivos">Ver cultivos</a>
      </header>
      <div class="panel">
        @if (cropRows()?.items?.length === 0) {
          <mw-state class="p-5" title="Todavía no hay cultivos" />
        } @else {
          <mw-table
            file="Cultivos"
            caption="Cultivos"
            [columns]="cropColumns"
            [page]="cropRows()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            (edit)="openCrop($event)"
            [failed]="crops.status() === 'error' || plantings.status() === 'error'"
            (retry)="crops.reload(); plantings.reload()"
          />
        }
      </div>
    </section>

    <section class="mb-8" aria-labelledby="detalle-campanas">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-campanas" class="title text-lg">Campañas</h2>
        <a class="more" routerLink="/campo/campanas">Ver campañas</a>
      </header>
      <div class="panel">
        @if (campaignRows()?.items?.length === 0) {
          <mw-state class="p-5" title="Todavía no hay campañas" />
        } @else {
          <mw-table
            file="Campañas"
            caption="Campañas"
            [columns]="campaignColumns"
            [page]="campaignRows()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver la ficha"
            (edit)="openCampaign($event)"
            [failed]="campaigns.status() === 'error' || plantings.status() === 'error'"
            (retry)="campaigns.reload(); plantings.reload()"
          />
        }
      </div>
      <p class="text-ink-2 mt-2 text-sm">Los cultivos que duran varios años no van en una campaña.</p>
    </section>

    <section aria-labelledby="detalle-cosechas">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-cosechas" class="title text-lg">Cosechas de los últimos 12 meses</h2>
        <a class="more" routerLink="/campo/cosechas">Ver cosechas</a>
      </header>
      <div class="panel">
        @if (totals()?.items?.length === 0) {
          <mw-state class="p-5" title="No hay cosechas en estas fechas" />
        } @else {
          <mw-table
            file="Cosechas"
            caption="Cosechas"
            [columns]="harvestColumns"
            [page]="totals()"
            [paged]="false"
            [failed]="harvests.status() === 'error'"
            (retry)="harvests.reload()"
          />
        }
      </div>
    </section>

    <section class="mt-8" aria-labelledby="detalle-labores">
      <header class="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="detalle-labores" class="title text-lg">Labores de los últimos 12 meses</h2>
        <a class="more" routerLink="/campo/labores">Ver labores</a>
      </header>
      <div class="panel">
        @if (works()?.items?.length === 0) {
          <mw-state class="p-5" title="No hay labores en estas fechas" />
        } @else {
          <mw-table
            file="Labores"
            caption="Labores"
            [columns]="workColumns"
            [page]="works()"
            [paged]="false"
            [editable]="always"
            openLabel="Ver las labores"
            (edit)="openWork($event)"
            [failed]="year.failed()"
            (retry)="year.retry()"
          />
        }
      </div>
    </section>
  `,
  styles: `
    .more {
      display: inline-flex;
      min-height: 2.75rem;
      align-items: center;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class FieldDetailPage {
  protected readonly farm = inject(Farm);
  private readonly router = inject(Router);
  protected readonly tabs = FIELD_TABS;
  protected readonly always = () => true;

  protected readonly year = figures(() => lastYear(todayIso()));
  private readonly farms = live<FarmView[]>(() => '/api/v1/farms?archived=false');
  protected readonly crops = live<CropView[]>(() => '/api/v1/crops?archived=false');
  protected readonly campaigns = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly plantings = live<PlantingView[]>(() => '/api/v1/plantings');

  protected readonly groups = computed(() => {
    const { work = [], sales, costs } = this.year.shown() ?? {};
    const farms = new Map((this.farms.hasValue() ? this.farms.value() : []).map((f) => [f.id, f]));
    const tasks = this.farm.data()?.tasks ?? [];
    return this.farm.sites().map((site) => {
      const rows = site.plots.map((plot): PlotRow => {
        const own = within(work, { plotId: plot.id });
        const sum = (key: 'minutes' | 'liters' | 'harvestKg') => own.reduce((s, w) => s + w[key], 0);
        return {
          plot,
          minutes: sum('minutes'),
          liters: sum('liters'),
          harvestKg: sum('harvestKg'),
          earned: cents(within(sales ?? [], { plotId: plot.id })),
          spent: within(costs ?? [], { plotId: plot.id }).reduce((s, c) => s + c.cents, 0),
          tasks: tasks.filter((t) => t.plotId === plot.id && t.status !== 'done').length,
        };
      });
      const detail = [farms.get(site.id)?.location, this.farm.size(site)].filter(Boolean).join(', ');
      return { site, detail, page: whole(rows) };
    });
  });
  protected readonly plotColumns = computed<Column<PlotRow>[]>(() => [
    { label: 'Parcela', text: (r) => r.plot.name },
    {
      label: 'Cultivo',
      text: (r) => [r.plot.crop ?? 'Sin cultivo', r.plot.variety].filter(Boolean).join(', '),
    },
    {
      label: 'Superficie',
      main: true,
      numeric: true,
      text: (r) => (r.plot.areaHa ? this.farm.area(r.plot.areaHa) : NONE),
    },
    {
      label: 'Trabajo',
      raw: (r) => +(r.minutes / 60).toFixed(2),
      numeric: true,
      text: (r) => this.amount(r.minutes / 60, 'h'),
    },
    {
      label: 'Riego',
      raw: (r) => r.liters / 1000,
      numeric: true,
      text: (r) => this.amount(r.liters / 1000, 'm³'),
    },
    { label: 'Cosecha', raw: (r) => r.harvestKg, numeric: true, text: (r) => this.amount(r.harvestKg, 'kg') },
    // Solo a quien puede ver las ventas o los costes.
    ...(this.year.shown()?.sales
      ? [
          {
            label: 'Ventas',
            raw: (r: PlotRow) => r.earned / 100,
            numeric: true,
            text: (r: PlotRow) => (r.earned ? eur(r.earned) : NONE),
          },
        ]
      : []),
    ...(this.year.shown()?.costs
      ? [
          {
            label: 'Costes',
            raw: (r: PlotRow) => r.spent / 100,
            numeric: true,
            text: (r: PlotRow) => (r.spent ? eur(r.spent) : NONE),
          },
        ]
      : []),
    { label: 'Tareas', numeric: true, text: (r) => (r.tasks ? num(r.tasks) : NONE) },
  ]);

  protected readonly cropRows = computed<Page<CropRow> | null>(() => {
    if (!this.crops.hasValue() || !this.plantings.hasValue() || !this.farm.data()) return null;
    const plots = new Map(this.farm.plots().map((p) => [p.id, p]));
    const active = this.plantings.value().filter((p) => p.status === 'active');
    return whole(
      this.crops.value().map((crop) => {
        const ids = new Set(active.filter((p) => p.cropId === crop.id).map((p) => p.plotId));
        return { crop, plots: [...ids].flatMap((id) => plots.get(id) ?? []) };
      }),
    );
  });
  protected readonly cropColumns: Column<CropRow>[] = [
    { label: 'Cultivo', text: (r) => r.crop.name },
    { label: 'Variedades', text: (r) => r.crop.varieties.join(', ') || NONE },
    { label: 'Duración', text: (r) => (r.crop.permanent ? 'Varios años' : 'Una campaña') },
    { label: 'Parcelas donde está', text: (r) => r.plots.map((p) => p.name).join(', ') || 'Ninguna' },
    {
      label: 'Superficie',
      numeric: true,
      text: (r) => {
        const area = r.plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0);
        return area ? this.farm.area(area) : NONE;
      },
    },
  ];

  protected readonly campaignRows = computed<Page<CampaignRow> | null>(() => {
    if (!this.campaigns.hasValue() || !this.plantings.hasValue()) return null;
    const plantings = this.plantings.value();
    return whole(
      this.campaigns.value().map((campaign) => ({
        campaign,
        plantings: plantings.filter((p) => p.campaignId === campaign.id),
      })),
    );
  });
  protected readonly campaignColumns: Column<CampaignRow>[] = [
    { label: 'Campaña', text: (r) => r.campaign.name },
    {
      label: 'Fechas',
      text: ({ campaign: c }) =>
        [c.startDate, c.endDate].map((d) => (d ? longDate(d) : 'sin fecha')).join(' – '),
    },
    {
      label: 'Estado',
      text: (r) => (r.campaign.closed ? 'Cerrada' : 'Abierta'),
      tag: (r) => (r.campaign.closed ? 'idle' : 'ok'),
    },
    { label: 'Cultivos', text: (r) => [...new Set(r.plantings.map((p) => p.crop))].join(', ') || 'Ninguno' },
    { label: 'Previstos', numeric: true, text: (r) => this.inStatus(r, 'planned') },
    { label: 'En curso', main: true, numeric: true, text: (r) => this.inStatus(r, 'active') },
    { label: 'Terminados', numeric: true, text: (r) => this.inStatus(r, 'finished') },
  ];

  protected readonly harvests = live<HarvestTotal[]>(() => ({
    url: '/api/v1/activities/harvests',
    params: { ...lastYear(todayIso()) },
  }));
  protected readonly totals = computed(() =>
    this.harvests.hasValue() ? whole(this.harvests.value()) : null,
  );
  protected readonly harvestColumns: Column<HarvestTotal>[] = [
    { label: 'Cultivo', text: (t) => t.crop ?? 'Sin cultivo indicado' },
    { label: 'Parcelas', text: (t) => t.plots.map((p) => p.name).join(', ') },
    { label: 'Recogidas', numeric: true, text: (t) => num(t.harvests) },
    { label: 'Cantidad', main: true, numeric: true, text: (t) => `${num(t.quantity)} ${t.unit}` },
    { label: 'Al almacén', numeric: true, text: (t) => (t.stored ? `${num(t.stored)} ${t.unit}` : NONE) },
    {
      label: 'Otro destino',
      text: (t) => t.destinations.flatMap((d) => d.name ?? []).join(', ') || NONE,
    },
  ];

  /** Una fila por cada tipo de labor. */
  protected readonly works = computed(() => {
    const rows = this.year.shown()?.work;
    if (!rows) return null;
    return whole(
      ACTIVITY_KINDS.map((kind): WorkRow => {
        const own = rows.filter((w) => w.kind === kind);
        const sum = (key: 'count' | 'minutes' | 'liters') => own.reduce((s, w) => s + w[key], 0);
        const plots = new Set(own.map((w) => w.plotId)).size;
        return { kind, plots, count: sum('count'), minutes: sum('minutes'), liters: sum('liters') };
      }).filter((r) => r.count),
    );
  });
  protected readonly workColumns: Column<WorkRow>[] = [
    { label: 'Tipo', text: (r) => ACTIVITY_LABELS[r.kind] },
    { label: 'Veces', main: true, numeric: true, text: (r) => num(r.count) },
    { label: 'Parcelas', numeric: true, text: (r) => num(r.plots) },
    { label: 'Trabajo', numeric: true, text: (r) => (r.minutes ? `${num(r.minutes / 60, 0)} h` : NONE) },
    { label: 'Agua', numeric: true, text: (r) => (r.liters ? `${num(r.liters / 1000, 0)} m³` : NONE) },
  ];

  /** Abren la ficha de cada uno. */
  protected openWork({ kind }: WorkRow) {
    void this.router.navigate(['/campo/labores/detalle'], { queryParams: { kind, ...lastYear(todayIso()) } });
  }
  protected openCampaign({ campaign }: CampaignRow) {
    void this.router.navigate(['/campo/campanas', campaign.id]);
  }
  protected openCrop({ crop }: CropRow) {
    void this.router.navigate(['/campo/cultivos', crop.id]);
  }
  protected open({ plot }: PlotRow) {
    void this.router.navigate(['/campo/parcelas', plot.id]);
  }
  private inStatus({ plantings }: CampaignRow, status: PlantingView['status']) {
    return num(plantings.filter((p) => p.status === status).length);
  }
  private amount(value: number, unit: string) {
    if (!this.year.shown()) return this.year.failed() ? NONE : '…';
    return value ? `${num(value, 0)} ${unit}` : NONE;
  }
}
