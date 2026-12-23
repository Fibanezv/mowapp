import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { Dashboard, TaskView, Weather } from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { num } from './format';
import { aerial } from './series';
import { Session } from './session';
import { Toasts } from '../ui/toasts';

/** Datos de la explotación y parcela seleccionada, compartidos por todos los widgets. */
@Injectable({ providedIn: 'root' })
export class Farm {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);

  readonly board = httpResource<Dashboard>(() => (this.session.ready() ? '/api/v1/dashboard' : undefined));
  readonly data = computed(() => (this.board.hasValue() ? this.board.value() : null));
  readonly plotId = signal<string | null>(null);

  readonly plots = computed(() => this.data()?.plots ?? []);
  readonly scene = computed(() => aerial(this.plots()));
  readonly plot = computed(() => this.plots().find((p) => p.id === this.plotId()) ?? null);
  readonly activities = computed(() => this.only(this.data()?.activities ?? []));
  readonly tasks = computed(() => this.only(this.data()?.tasks ?? []));
  readonly lots = computed(() => this.only(this.data()?.lots ?? []));

  private readonly weatherRes = httpResource<Weather>(() => {
    const id = this.plotId() ?? this.plots()[0]?.id;
    return id ? `/api/v1/weather/${id}` : undefined;
  });
  readonly weather = computed(() => (this.weatherRes.hasValue() ? this.weatherRes.value() : null));
  readonly weatherFailed = computed(() => this.weatherRes.status() === 'error');

  readonly canComplete = computed(() => this.session.can('tasks.complete'));

  /** Superficie en la unidad elegida por la empresa. */
  area(ha: number | null) {
    return this.session.view()?.organization.areaUnit === 'm2'
      ? `${num((ha ?? 0) * 10_000)} m²`
      : `${num(ha ?? 0)} ha`;
  }

  toggle(id: string) {
    this.plotId.update((current) => (current === id ? null : id));
  }

  retryWeather() {
    this.weatherRes.reload();
  }

  /** Cambia al momento y deshace si el servidor no lo acepta. */
  async setTask(task: TaskView, status: TaskView['status']) {
    this.patchTask(task.id, status);
    try {
      await firstValueFrom(this.http.patch(`/api/v1/tasks/${task.id}`, { status }));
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
