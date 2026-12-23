import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import type { Dashboard, LotJourney, PeriodFigures, TaskView, Weather } from '@mowapp/shared';
import { num, todayIso } from './format';
import { lastYear, type Period } from './series';
import { groupByFarm } from './sites';
import { live, Records } from './records';
import { Session } from './session';
import { Toasts } from '../ui/toasts';

const FARM_KEY = 'mowapp.finca';

/** Datos de la explotación y parcela seleccionada, compartidos por todos los widgets. */
@Injectable({ providedIn: 'root' })
export class Farm {
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);

  readonly board = live<Dashboard>(() => (this.session.ready() ? '/api/v1/dashboard' : undefined));
  readonly data = computed(() => (this.board.hasValue() ? this.board.value() : null));
  readonly plotId = signal<string | null>(null);

  readonly plots = computed(() => this.data()?.plots ?? []);
  /** Empresa → fincas → parcelas. Las parcelas sin finca forman un grupo aparte. */
  readonly sites = computed(() => groupByFarm(this.data()?.farms ?? [], this.plots()));
  /** Con una sola finca no hay nada que elegir. */
  readonly many = computed(() => this.sites().length > 1);
  readonly plot = computed(() => this.plots().find((p) => p.id === this.plotId()) ?? null);
  /** Finca de la parcela elegida. */
  readonly plotSite = computed(() => {
    const plot = this.plot();
    return (plot && this.sites().find((s) => s.plots.includes(plot))) ?? null;
  });
  private readonly chosen = signal(localStorage.getItem(FARM_KEY) ?? '');
  /** Finca que se está viendo en el panel y en Campo; vacía, todas. Se recuerda en este navegador. */
  readonly farmId = computed(() => {
    const id = this.chosen();
    if (!this.many() || !this.sites().some((s) => s.id === id)) return '';
    return this.plotSite()?.id ?? id;
  });
  readonly site = computed(() => this.sites().find((s) => s.id === this.farmId()) ?? null);
  readonly visible = computed(() => (this.farmId() ? [this.site()!] : this.sites()));
  /** Lo que se está viendo, para pedirlo o enlazarlo. */
  readonly place = computed((): Record<string, string> => {
    const [plotId, farmId] = [this.plotId(), this.farmId()];
    if (plotId) return { plotId };
    return farmId ? { farmId } : {};
  });
  readonly scoped = computed(() => Object.keys(this.place()).length > 0);
  readonly shapes = computed(
    () =>
      new Map(this.sites().flatMap((s) => s.scene.shapes.map((shape) => [shape.plot.id, shape] as const))),
  );

  /** Fechas elegidas en el panel; sin ellas, los últimos doce meses. */
  readonly period = signal<Period | null>(null, {
    equal: (a, b) => a?.from === b?.from && a?.to === b?.to,
  });
  private readonly periodRes = live<PeriodFigures>(() => {
    const period = this.period();
    return period && this.session.ready()
      ? { url: '/api/v1/dashboard/period', params: { ...period } }
      : undefined;
  });
  readonly periodFailed = computed(() => !!this.period() && this.periodRes.status() === 'error');
  /** Labores y ventas con las fechas a las que corresponden. Al cambiarlas, siguen las anteriores hasta que llegan. */
  readonly figures = linkedSignal<
    (PeriodFigures & { range: Period; chosen: boolean }) | null,
    PeriodFigures & { range: Period; chosen: boolean }
  >({
    source: () => {
      const period = this.period();
      if (period)
        return this.periodRes.hasValue() ? { ...this.periodRes.value(), range: period, chosen: true } : null;
      const data = this.data();
      return data && { ...data, range: lastYear(todayIso()), chosen: false };
    },
    computation: (now, before) =>
      now ?? before?.value ?? { activities: [], orders: null, range: lastYear(todayIso()), chosen: false },
  });
  readonly activities = computed(() => this.only(this.figures().activities));
  readonly tasks = computed(() => this.only(this.data()?.tasks ?? []));
  private readonly lotsRes = live<LotJourney[]>(() =>
    this.session.ready() && this.scoped()
      ? { url: '/api/v1/dashboard/lots', params: this.place() }
      : undefined,
  );
  /** `null` mientras se cargan. */
  readonly lots = computed(() => {
    if (!this.scoped()) return this.data()?.lots ?? [];
    return this.lotsRes.hasValue() ? this.lotsRes.value() : null;
  });
  readonly lotsFailed = computed(() => this.scoped() && this.lotsRes.status() === 'error');

  /** Sin parcela elegida se usa la primera de la finca que esté dibujada. */
  readonly weatherPlot = computed(() => {
    const plot =
      this.plot() ??
      this.visible()
        .flatMap((s) => s.plots)
        .find((p) => p.center);
    return plot?.center ? plot : null;
  });
  /** De dónde es la previsión, si hay más de una finca. */
  readonly weatherPlace = computed(() => {
    const plot = this.plot();
    if (plot) return plot.name;
    const from = this.weatherPlot();
    return (this.many() && this.sites().find((s) => from && s.plots.includes(from))?.name) || '';
  });
  private readonly weatherRes = httpResource<Weather>(() => {
    const id = this.weatherPlot()?.id;
    return id ? `/api/v1/weather/${id}` : undefined;
  });
  readonly weather = computed(() => (this.weatherRes.hasValue() ? this.weatherRes.value() : null));
  readonly weatherFailed = computed(() => this.weatherRes.status() === 'error');

  readonly canComplete = computed(() => this.session.can('tasks.complete'));

  /** Superficie en la unidad elegida por la empresa. */
  area(ha: number | null, decimals = 1) {
    return this.session.view()?.organization.areaUnit === 'm2'
      ? `${num((ha ?? 0) * 10_000, 0)} m²`
      : `${num(ha ?? 0, decimals)} ha`;
  }

  /** Pasa a ver una finca entera; vacía, todas. */
  chooseFarm(id: string) {
    this.chosen.set(id);
    localStorage.setItem(FARM_KEY, id);
    this.plotId.set(null);
  }
  toggle(id: string) {
    this.plotId.update((current) => (current === id ? null : id));
  }

  retryPeriod() {
    this.periodRes.reload();
  }
  retryLots() {
    this.lotsRes.reload();
  }
  retryWeather() {
    this.weatherRes.reload();
  }

  /** Cambia al momento y deshace si el servidor no lo acepta. */
  async setTask(task: TaskView, status: TaskView['status']) {
    this.patchTask(task.id, status);
    try {
      await this.records.send('PATCH', `/tasks/${task.id}`, { status });
      if (status === 'done')
        this.toasts.show(`Hecho: ${task.title}`, 'ok', {
          label: 'Deshacer',
          run: () => void this.setTask({ ...task, status }, task.status),
        });
    } catch {
      this.patchTask(task.id, task.status);
      this.toasts.show('No se ha podido guardar el cambio. Inténtalo de nuevo.', 'error');
    }
  }

  private patchTask(id: string, status: TaskView['status']) {
    this.board.update((d) => d && { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, status } : t)) });
  }

  private only<T extends { plotId: string | null; farmId: string | null }>(rows: T[]) {
    const id = this.plotId();
    if (id) return rows.filter((r) => r.plotId === id);
    const farm = this.farmId();
    return farm ? rows.filter((r) => r.plotId && (r.farmId ?? 'none') === farm) : rows;
  }
}
