import { computed, inject, Injectable, signal } from '@angular/core';
import type { Dashboard, TaskView } from '@mowapp/shared';
import { dayDiff, num } from './format';
import { type Place, within } from './place';
import { groupByFarm, type Site } from './sites';
import { live, Records } from './records';
import { Session } from './session';
import { Toasts } from '../ui/toasts';

const FARM_KEY = 'mowapp.finca';

/** Fincas, parcelas y tareas, y lo que se ha elegido ver en Campo. */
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
  /** Finca que se está viendo en Campo; vacía, todas. Se recuerda en este navegador. */
  readonly farmId = computed(() => {
    const id = this.chosen();
    if (!this.many() || !this.sites().some((s) => s.id === id)) return '';
    return this.plotSite()?.id ?? id;
  });
  readonly site = computed(() => this.sites().find((s) => s.id === this.farmId()) ?? null);
  readonly visible = computed(() => (this.farmId() ? [this.site()!] : this.sites()));
  /** Lo que se está viendo, para pedirlo o enlazarlo. */
  readonly place = computed((): Place => {
    const [plotId, farmId] = [this.plotId(), this.farmId()];
    if (plotId) return { plotId };
    return farmId ? { farmId } : {};
  });
  readonly shapes = computed(
    () =>
      new Map(this.sites().flatMap((s) => s.scene.shapes.map((shape) => [shape.plot.id, shape] as const))),
  );

  readonly tasks = computed(() => within(this.data()?.tasks ?? [], this.place()));

  readonly canComplete = computed(() => this.session.can('tasks.complete'));
  readonly seesSales = computed(() => this.session.can('sales.view'));

  /** Superficie en la unidad elegida por la empresa. */
  area(ha: number | null, decimals = 1) {
    return this.session.view()?.organization.areaUnit === 'm2'
      ? `${num((ha ?? 0) * 10_000, 0)} m²`
      : `${num(ha ?? 0, decimals)} ha`;
  }

  /** Lo que da cada hectárea o cada metro, según la unidad de la empresa. */
  perArea(kg: number, ha: number) {
    return this.session.view()?.organization.areaUnit === 'm2'
      ? `${num(kg / ha / 10_000, 2)} kg/m²`
      : `${num(kg / ha, 0)} kg/ha`;
  }

  /** Quien no usa fincas ve sus parcelas con el nombre de la empresa. */
  nameOf(site: Site) {
    return (!this.many() && site.id === 'none' && this.session.view()?.organization.name) || site.name;
  }
  /** Filtro de sus cifras. Con una sola finca, todo lo de la empresa es suyo. */
  placeOf(site: Site): Place {
    return this.many() ? { farmId: site.id } : {};
  }
  /** Cuántas parcelas tiene y cuánto miden. */
  size({ plots }: Site) {
    const area = plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0);
    const count = plots.length === 1 ? '1 parcela' : `${plots.length || 'Sin'} parcelas`;
    return area ? `${count}, ${this.area(area)}` : count;
  }
  /** Tareas sin hacer de sus parcelas. */
  pending(site: Site) {
    return within(this.data()?.tasks ?? [], { farmId: site.id }).filter((t) => t.status !== 'done');
  }
  /** Cuántas de ellas están atrasadas. */
  late(site: Site) {
    return this.pending(site).filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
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
}
