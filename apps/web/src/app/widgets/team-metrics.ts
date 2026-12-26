import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { TeamFigure } from '@mowapp/shared';
import { num, todayIso } from '../core/format';
import { asBefore, simpleCard, spanText, yearBefore } from '../core/metric';
import { share, sums } from '../core/parts';
import { ranged } from '../core/ranged';
import { lastYear, readPeriod } from '../core/series';
import { TONE } from '../core/tones';
import type { MetricCard } from '../ui/metric-cards';
import { MetricBlock } from './metric-block';

const hours = (minutes: number) => `${num(minutes / 60, minutes && minutes < 600 ? 1 : 0)} h`;
const count = (n: number) => num(n, 0);
const activities = (n: number) => `${num(n, 0)} ${n === 1 ? 'labor' : 'labores'}`;
const tasks = (n: number) => `${num(n, 0)} ${n === 1 ? 'tarea' : 'tareas'}`;

/** Horas y labores que anota cada persona, y tareas que termina. */
@Component({
  selector: 'mw-team-metrics',
  imports: [MetricBlock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<mw-metric-block
    title="Trabajo anotado"
    label="Persona"
    all="Todo el equipo"
    param="persona"
    [info]="info()"
    [options]="fixed() ? [] : people()"
    [chosen]="userId()"
    [from]="from()"
    [to]="to()"
    [cards]="cards()"
    [ready]="!!data.shown()"
    [failed]="data.failed()"
    (retry)="data.retry()"
  />`,
})
export class TeamMetrics {
  /** Por el identificador con el que firman, no por el de su puesto. */
  readonly people = input.required<{ id: string; name: string }[]>();
  readonly userId = input('');
  /** La persona es la de la página. */
  readonly fixed = input(false, { transform: booleanAttribute });
  /** Su ficha, si es fija. */
  readonly base = input('');
  readonly from = input('');
  readonly to = input('');
  protected readonly data = ranged<TeamFigure[]>(
    '/api/v1/team/figures',
    () => readPeriod(this.from(), this.to()) ?? lastYear(todayIso()),
  );
  private readonly before = ranged<TeamFigure[]>('/api/v1/team/figures', () =>
    yearBefore(readPeriod(this.from(), this.to()) ?? lastYear(todayIso())),
  );
  protected readonly info = computed(() => {
    const range = this.data.shown()?.range;
    const name = this.fixed()
      ? ''
      : (this.people().find((p) => p.id === this.userId())?.name ?? 'Todo el equipo');
    return range ? spanText(name, range) : name;
  });

  protected readonly cards = computed<MetricCard[]>(() => {
    const shown = this.data.shown();
    if (!shown) return [];
    const { data, range } = shown;
    const one = this.userId();
    const own = data.filter((r) => !one || r.userId === one);
    const old = this.before.shown();
    const prior = asBefore(old, range) ? old!.data.filter((r) => !one || r.userId === one) : [];
    const names = new Map(this.people().map((p) => [p.id, p.name]));
    const parts = (amount: (r: TeamFigure) => number, write: (n: number) => string) =>
      one
        ? []
        : share(
            sums(own, (r) => names.get(r.userId) ?? 'Otras personas', amount),
            write,
          );
    const work = this.base()
      ? { link: `${this.base()}/labores`, query: {} }
      : { link: '/campo/labores/detalle', query: { ...range } };
    return [
      simpleCard(
        own,
        range,
        (r) => r.minutes,
        hours,
        {
          title: 'Horas anotadas',
          icon: 'today',
          color: TONE.work,
          none: 'Sin horas anotadas.',
          parts: parts((r) => r.minutes, hours),
          ...work,
        },
        prior,
      ),
      simpleCard(
        own,
        range,
        (r) => r.activities,
        count,
        {
          describe: activities,
          title: 'Labores anotadas',
          icon: 'work',
          color: TONE.sales,
          none: 'Sin labores anotadas.',
          parts: parts((r) => r.activities, count),
          ...work,
        },
        prior,
      ),
      simpleCard(
        own,
        range,
        (r) => r.tasks,
        count,
        {
          describe: tasks,
          title: 'Tareas hechas',
          icon: 'check',
          color: TONE.harvest,
          none: 'Sin tareas hechas.',
          parts: parts((r) => r.tasks, count),
          link: this.base() ? `${this.base()}/tareas` : '/agenda',
          query: this.base() ? {} : { vista: 'lista' },
        },
        prior,
      ),
    ];
  });
}
