import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import type { Dashboard, PeriodFigures, TaskView, Weather } from '@mowapp/shared';
import { num, todayIso } from './format';
import { aerial, lastYear, type Period } from './series';
import { live, Records } from './records';
import { Session } from './session';
import { Toasts } from '../ui/toasts';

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
  /** Finca elegida en la página de parcelas; vacía, todas. */
  readonly farmId = signal('');
  readonly shown = computed(() => this.plots().filter((p) => !this.farmId() || p.farmId === this.farmId()));
  readonly scene = computed(() => aerial(this.shown()));
  readonly plot = computed(() => this.plots().find((p) => p.id === this.plotId()) ?? null);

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
  readonly lots = computed(() => this.only(this.data()?.lots ?? []));

  /** Sin parcela elegida se usa la primera que esté dibujada. */
  readonly weatherPlot = computed(() => {
    const plot = this.plot() ?? this.plots().find((p) => p.center);
    return plot?.center ? plot : null;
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

  toggle(id: string) {
    this.plotId.update((current) => (current === id ? null : id));
  }

  retryPeriod() {
    this.periodRes.reload();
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

  private only<T extends { plotId: string | null }>(rows: T[]) {
    const id = this.plotId();
    return id ? rows.filter((r) => r.plotId === id) : rows;
  }
}
