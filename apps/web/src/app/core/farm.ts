import { computed, inject, Injectable, signal } from '@angular/core';
import { type Dashboard, IRRIGATION_LABELS, type PlotView, type TaskView } from '@mowapp/shared';
import { dayDiff, num } from './format';
import { type Place, within } from './place';
import { groupByFarm, type Site } from './sites';
import { live, Records } from './records';
import { Session } from './session';
import { Toasts } from '../ui/toasts';

/** Fincas, parcelas y tareas pendientes, para toda la aplicación. */
@Injectable({ providedIn: 'root' })
export class Farm {
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);

  readonly board = live<Dashboard>(() => (this.session.ready() ? '/api/v1/dashboard' : undefined));
  readonly data = computed(() => (this.board.hasValue() ? this.board.value() : null));
  /** Parcela cuya ficha está abierta: los formularios parten de ella. */
  readonly plotId = signal<string | null>(null);

  readonly plots = computed(() => this.data()?.plots ?? []);
  /** Empresa → fincas → parcelas. Las parcelas sin finca forman un grupo aparte. */
  readonly sites = computed(() => groupByFarm(this.data()?.farms ?? [], this.plots()));
  /** Con una sola finca no hay nada que elegir. */
  readonly many = computed(() => this.sites().length > 1);
  readonly shapes = computed(
    () =>
      new Map(this.sites().flatMap((s) => s.scene.shapes.map((shape) => [shape.plot.id, shape] as const))),
  );

  readonly canComplete = computed(() => this.session.can('tasks.complete'));
  readonly seesSales = computed(() => this.session.can('sales.view'));
  /** Las ventas, los costes o las dos cosas. */
  readonly seesResult = computed(() => this.seesSales() || this.session.can('costs.manage'));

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
  /** Superficie, riego y suelo de una parcela, en una línea. */
  about(plot: PlotView) {
    return [
      plot.areaHa ? this.area(plot.areaHa) : 'Sin superficie',
      plot.irrigation && IRRIGATION_LABELS[plot.irrigation].toLowerCase(),
      plot.soil && `suelo ${plot.soil.toLowerCase()}`,
      !plot.ring.length && 'sin dibujar en el mapa',
    ]
      .filter(Boolean)
      .join(', ');
  }
  /** Tareas sin hacer de sus parcelas o de una de ellas. */
  pending(site: Site, plotId?: string) {
    return within(this.data()?.tasks ?? [], plotId ? { plotId } : { farmId: site.id }).filter(
      (t) => t.status !== 'done',
    );
  }
  /** Cuántas de ellas están atrasadas. */
  late(site: Site, plotId?: string) {
    return this.pending(site, plotId).filter((t) => t.dueAt && dayDiff(t.dueAt) < 0).length;
  }

  /** «3 (1 atrasada)» o, si lo están todas, «3 atrasadas». */
  tasksText(pending: number, late: number) {
    const text = `${late} ${late === 1 ? 'atrasada' : 'atrasadas'}`;
    if (!late) return String(pending);
    return late === pending ? text : `${pending} (${text})`;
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
