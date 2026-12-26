import { type CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import type { Page, TaskView, Weather } from '@mowapp/shared';
import { addDays, addMonths, monthOf, weekOf } from '../core/calendar';
import { dayName, monthName, num, shortDate, todayIso } from '../core/format';
import { Farm } from '../core/farm';
import { placeOf, whole } from '../core/weather';
import { SKY_LABELS, SkyIcon } from '../ui/sky-icon';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Pager } from '../ui/pager';
import { PageNotices } from '../widgets/page-notices';
import { State } from '../ui/state';
import { apiMessage } from '../ui/form';
import { Toasts } from '../ui/toasts';
import { PlacePicker } from '../widgets/place';
import { TaskRow } from '../widgets/task-row';
import { Today } from '../widgets/today';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

type View = 'mes' | 'semana' | 'lista';
const VIEWS: { id: View; label: string }[] = [
  { id: 'mes', label: 'Mes' },
  { id: 'semana', label: 'Semana' },
  { id: 'lista', label: 'Lista' },
];
const PER_PAGE = 30;

/** Lo del día y debajo, a todo el ancho, las tareas en calendario o en lista. La vista, la fecha y los filtros viven en la dirección. */
@Component({
  selector: 'mw-agenda',
  imports: [PageNotices, DragDropModule, Icon, SkyIcon, PageTitle, Pager, PlacePicker, State, TaskRow, Today],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cdk-drag-preview {
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.25);
    }
    .cdk-drag-placeholder {
      opacity: 0.4;
    }
    .cdk-drop-list-receiving {
      background: var(--accent);
    }
  `,
  template: `
    <header class="mb-4 flex min-h-11 items-center justify-between gap-3">
      <h1 mwTitle>Agenda</h1>
      <mw-page-notices path="/agenda" />
    </header>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <mw-today [class.max-md:order-last]="tasksFirst" />
      <section class="min-w-0" aria-label="Todas las tareas">
        <div class="mb-4 flex flex-wrap items-end gap-3">
          <div class="flex max-w-100 min-w-0 grow basis-60 gap-3">
            <mw-place
              [farmId]="farmId() ?? ''"
              [plotId]="plotId() ?? ''"
              (changed)="go({ farmId: $event.farmId || null, plotId: $event.plotId || null, pagina: null })"
            />
          </div>
          <div class="panel flex p-px max-sm:w-full" role="group" aria-label="Vista">
            @for (v of views; track v.id) {
              <button
                class="min-h-10 rounded-[7px] px-3 font-medium max-sm:flex-1"
                [class]="view() === v.id ? 'bg-primary text-on-primary' : 'hover:bg-sunken'"
                [attr.aria-pressed]="view() === v.id"
                (click)="go({ vista: v.id === 'mes' ? null : v.id, pagina: null })"
              >
                {{ v.label }}
              </button>
            }
          </div>
          <div class="flex grow flex-wrap items-center gap-3">
            <label class="flex min-h-11 items-center gap-2 font-medium"
              ><input
                type="checkbox"
                class="accent-primary size-5"
                [checked]="mias() === '1'"
                (change)="go({ mias: mias() ? null : '1', pagina: null })"
              />Solo las mías</label
            >
            @if (view() === 'lista') {
              <label class="flex min-h-11 items-center gap-2 font-medium"
                ><input
                  type="checkbox"
                  class="accent-primary size-5"
                  [checked]="hechas() === '1'"
                  (change)="go({ hechas: hechas() ? null : '1', pagina: null })"
                />Ver las hechas</label
              >
            }
            @if (canManage()) {
              <button class="btn btn-primary ml-auto px-3" (click)="editors.task()">
                <mw-icon name="plus" [size]="18" />Nueva tarea
              </button>
            }
          </div>
          @if (view() !== 'lista') {
            <div class="flex w-full items-center gap-2">
              <h2 class="title mr-auto text-lg" aria-live="polite">{{ heading() }}</h2>
              <button class="btn btn-quiet" (click)="go({ dia: null })">Hoy</button>
              <button class="btn btn-quiet btn-icon" [attr.aria-label]="step('anterior')" (click)="move(-1)">
                <mw-icon name="left" />
              </button>
              <button class="btn btn-quiet btn-icon" [attr.aria-label]="step('siguiente')" (click)="move(1)">
                <mw-icon name="right" />
              </button>
            </div>
          }
        </div>
        @if (list.status() === 'error') {
          <div class="panel p-5">
            <mw-state
              kind="error"
              title="No se han podido cargar las tareas"
              action="Reintentar"
              (act)="list.reload()"
            />
          </div>
        } @else if (!data()) {
          <mw-state kind="loading" />
        } @else if (view() === 'lista') {
          <div class="panel overflow-hidden">
            <ul class="px-2 py-1" aria-label="Tareas" [attr.aria-busy]="list.isLoading()">
              @for (t of data()!.items; track t.id) {
                <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
              } @empty {
                <li class="p-3">
                  <mw-state
                    [title]="hechas() ? 'Todavía no hay tareas hechas' : 'No hay tareas pendientes'"
                  />
                </li>
              }
            </ul>
            @if (data()!.total) {
              <mw-pager
                class="border-line border-t"
                [page]="page()"
                [pageSize]="perPage"
                [total]="data()!.total"
                (go)="go({ pagina: $event })"
              />
            }
          </div>
        } @else {
          @if (data()!.total > data()!.items.length) {
            <p class="text-warning mb-3 font-medium">
              Solo se muestran {{ num(data()!.items.length) }} de {{ num(data()!.total) }} tareas. Usa la
              lista para verlas todas.
            </p>
          }
          <div class="panel overflow-hidden" cdkDropListGroup>
            <div
              class="border-line bg-sunken text-ink-2 grid grid-cols-7 border-b text-sm font-semibold"
              aria-hidden="true"
            >
              @for (d of ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']; track d) {
                <span class="py-2 text-center md:px-2 md:text-left">{{ d }}</span>
              }
            </div>
            <ol class="grid grid-cols-7" [attr.aria-label]="heading()">
              @for (c of cells(); track c.day; let i = $index) {
                <li
                  class="group border-line relative min-w-0 md:p-1"
                  [class]="view() === 'mes' ? 'min-h-13 md:min-h-28' : 'min-h-13 md:min-h-[24rem]'"
                  [class.border-l]="i % 7"
                  [class.border-t]="i > 6"
                  [class.bg-sunken]="c.outside"
                  cdkDropList
                  [cdkDropListData]="c.day"
                  [cdkDropListSortingDisabled]="true"
                  (cdkDropListDropped)="drop($event)"
                >
                  <!-- En pantallas pequeñas se toca el día y sus tareas salen debajo. -->
                  <button
                    class="flex h-full min-h-13 w-full flex-col items-center gap-1 pt-1.5 md:hidden"
                    [class]="day() === c.day ? 'bg-accent' : ''"
                    [attr.aria-pressed]="day() === c.day"
                    [attr.aria-label]="c.label"
                    (click)="go({ dia: c.day })"
                  >
                    <span
                      class="grid size-7 place-items-center rounded-full text-sm tabular-nums"
                      [class]="
                        c.today ? 'bg-primary text-on-primary font-semibold' : c.outside ? 'text-ink-2' : ''
                      "
                      >{{ c.number }}</span
                    >
                    @if (c.open) {
                      <span
                        class="size-1.5 rounded-full"
                        [class]="c.late ? 'bg-danger' : 'bg-primary'"
                      ></span>
                    }
                  </button>
                  <div class="hidden h-7 items-center justify-between md:flex">
                    <span
                      class="grid size-7 place-items-center rounded-full text-sm tabular-nums"
                      [class]="c.today ? 'bg-primary text-on-primary font-semibold' : 'text-ink-2'"
                      >{{ c.number }}</span
                    >
                    @if (forecast().get(c.day); as f) {
                      <span
                        class="text-ink-2 mr-auto ml-1 flex min-w-0 items-center gap-0.5 text-xs whitespace-nowrap"
                        [title]="f.label"
                        ><span class="sr-only">{{ f.label }}</span
                        ><mw-sky aria-hidden="true" [sky]="f.sky" [size]="20" /><span
                          class="font-medium max-lg:hidden"
                          aria-hidden="true"
                          >{{ f.range }}</span
                        >
                        @if (f.frost) {
                          <mw-icon class="text-warning" name="frost" [size]="13" />
                        }
                      </span>
                    }
                    @if (canManage()) {
                      <button
                        class="hover:bg-sunken grid size-7 place-items-center rounded-[6px] opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        [attr.aria-label]="'Nueva tarea el ' + c.name"
                        (click)="editors.task(undefined, { dueAt: c.day })"
                      >
                        <mw-icon name="plus" [size]="16" />
                      </button>
                    }
                  </div>
                  <div class="mt-1 hidden flex-col gap-1 md:flex">
                    @for (t of c.shown; track t.id) {
                      <button
                        cdkDrag
                        [cdkDragData]="t"
                        [cdkDragDisabled]="!canManage()"
                        [cdkDragStartDelay]="{ touch: 250, mouse: 0 }"
                        class="bg-surface border-line hover:border-ink-2 w-full rounded-[6px] border px-1.5 py-1 text-left text-sm leading-tight wrap-break-word hyphens-auto"
                        [class.truncate]="view() === 'mes'"
                        [class]="
                          t.status === 'done' ? 'text-ink-2' : isLate(t) ? 'text-danger font-medium' : ''
                        "
                        [attr.aria-label]="
                          t.title + (isLate(t) ? ', atrasada' : t.status === 'done' ? ', hecha' : '')
                        "
                        [title]="t.title"
                        (click)="editors.openTask(t)"
                      >
                        <span [class.line-through]="t.status === 'done'">{{ t.title }}</span>
                        @if (view() === 'semana') {
                          <span class="text-ink-2 mt-0.5 block text-xs font-normal"
                            >{{ t.plotName ?? 'Toda la empresa'
                            }}{{ t.assignee ? ', ' + t.assignee : '' }}</span
                          >
                        }
                      </button>
                    }
                    @if (c.more) {
                      <button
                        class="min-h-6 px-2 text-left text-sm font-medium underline underline-offset-2"
                        [attr.aria-label]="'Ver las ' + (c.more + c.shown.length) + ' tareas del ' + c.name"
                        (click)="go({ vista: 'semana', dia: c.day })"
                      >
                        {{ c.more }} más
                      </button>
                    }
                  </div>
                </li>
              }
            </ol>
          </div>
          <section class="mt-4 md:hidden" [attr.aria-label]="'Tareas del ' + dayTitle()">
            <h2 class="title mb-2">{{ dayTitle() }}</h2>
            @if (forecast().get(day()); as f) {
              <p class="text-ink-2 mb-2 flex items-center gap-1.5 text-sm">
                <mw-sky aria-hidden="true" [sky]="f.sky" [size]="22" />{{ f.label }}
              </p>
            }
            <ul class="panel px-2 py-1">
              @for (t of ofDay(); track t.id) {
                <li class="border-line border-b last:border-0"><mw-task-row [task]="t" /></li>
              } @empty {
                <li class="text-ink-2 p-3">Sin tareas este día.</li>
              }
            </ul>
            @if (canManage()) {
              <button class="btn btn-primary mt-3" (click)="editors.task(undefined, { dueAt: day() })">
                <mw-icon name="plus" [size]="18" />Añadir a este día
              </button>
            }
          </section>
          @if (canManage()) {
            <p class="text-ink-2 mt-3 hidden text-sm md:block">
              Arrastra una tarea para cambiarla de día, o ábrela y edita su fecha.
              @if (forecast().size) {
                Previsión en {{ farm.nameOf(site()!) }}.
              }
            </p>
          }
        }
      </section>
    </div>
  `,
})
export class AgendaPage {
  readonly vista = input<string>();
  readonly dia = input<string>();
  readonly mias = input<string>();
  readonly hechas = input<string>();
  readonly pagina = input<string>();
  readonly farmId = input<string>();
  readonly plotId = input<string>();

  protected readonly editors = inject(Editors);
  protected readonly farm = inject(Farm);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);
  /**
   * En el móvil va antes lo del día, salvo si se llega por un enlace a unas tareas concretas.
   * Se decide al entrar, para que nada cambie de sitio al filtrar.
   */
  protected readonly tasksFirst = ['vista', 'dia', 'farmId', 'plotId'].some((key) =>
    this.route.queryParamMap.has(key),
  );
  protected readonly views = VIEWS;
  protected readonly perPage = PER_PAGE;
  protected readonly num = num;
  protected readonly canManage = computed(() => this.session.can('tasks.manage'));

  protected readonly view = computed<View>(() => VIEWS.find((v) => v.id === this.vista())?.id ?? 'mes');
  protected readonly day = computed(() => {
    const day = this.dia() ?? '';
    return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : todayIso();
  });
  protected readonly page = computed(() => Math.max(1, Math.trunc(Number(this.pagina())) || 1));
  private readonly days = computed(() =>
    this.view() === 'semana' ? weekOf(this.day()) : monthOf(this.day()),
  );
  protected readonly heading = computed(() => {
    if (this.view() === 'mes') return monthName(this.day());
    const days = this.days();
    return `Del ${shortDate(days[0]!)} al ${shortDate(days[6]!)}`;
  });
  protected readonly dayTitle = computed(() => dayName(this.day()));

  protected readonly list = live<Page<TaskView>>(() => {
    const [farmId, plotId] = [this.farmId(), this.plotId()];
    const mine = {
      mine: String(this.mias() === '1'),
      ...(farmId && { farmId }),
      ...(plotId && { plotId }),
    };
    if (this.view() === 'lista') {
      const state = this.hechas() ? 'done' : 'open';
      return { url: '/api/v1/tasks', params: { ...mine, state, page: this.page(), pageSize: PER_PAGE } };
    }
    const days = this.days();
    return {
      url: '/api/v1/tasks',
      params: { ...mine, state: 'all', from: days[0]!, to: days.at(-1)!, pageSize: 500 },
    };
  });
  /** Mantiene lo anterior a la vista mientras llega lo siguiente, salvo al cambiar de vista. */
  protected readonly data = linkedSignal<{ view: View; now: Page<TaskView> | null }, Page<TaskView> | null>({
    source: () => ({ view: this.view(), now: this.list.hasValue() ? this.list.value() : null }),
    computation: (source, before) =>
      source.now ?? (before && before.source.view === source.view ? before.value : null),
  });
  protected readonly ofDay = computed(() => (this.data()?.items ?? []).filter((t) => t.dueAt === this.day()));

  protected readonly cells = computed(() => {
    const tasks = this.data()?.items ?? [];
    const today = todayIso();
    const month = this.day().slice(0, 7);
    const max = this.view() === 'mes' ? 3 : 100;
    return this.days().map((day) => {
      const all = tasks.filter((t) => t.dueAt === day);
      const open = all.filter((t) => t.status !== 'done').length;
      const name = dayName(day).toLowerCase();
      // Si solo sobra una, se muestra: «1 más» ocuparía lo mismo.
      const shown = all.length <= max + 1 ? all : all.slice(0, max);
      return {
        day,
        name,
        number: Number(day.slice(8)),
        today: day === today,
        outside: this.view() === 'mes' && day.slice(0, 7) !== month,
        shown,
        more: all.length - shown.length,
        open,
        late: day < today,
        label: `${name}, ${open === 1 ? '1 tarea pendiente' : `${open || 'sin'} tareas pendientes`}`,
      };
    });
  });

  /** El tiempo de los próximos días, en la finca elegida o en la primera que tenga plano. */
  protected readonly site = computed(() => {
    const sites = this.farm.sites();
    return sites.find((s) => s.id === this.farmId()) ?? sites.find((s) => placeOf(s)) ?? null;
  });
  private readonly weather = httpResource<Weather>(() => {
    const plot = this.site() && placeOf(this.site()!);
    return plot ? `/api/v1/weather/${plot.id}` : undefined;
  });
  protected readonly forecast = computed(() => {
    const days = this.weather.hasValue() ? this.weather.value().days : [];
    return new Map(
      days.map((d) => {
        const [min, max] = [whole(d.min), whole(d.max)];
        const rain = d.rainMm >= 0.1 ? `, ${num(d.rainMm)} mm de lluvia` : '';
        return [
          d.date,
          {
            sky: d.sky,
            range: `${max}° ${min}°`,
            frost: d.min <= 0,
            label: `${SKY_LABELS[d.sky]}, entre ${min} y ${max} grados${rain}${d.min <= 0 ? ', helada' : ''}`,
          },
        ];
      }),
    );
  });

  protected isLate(t: TaskView) {
    return t.status !== 'done' && !!t.dueAt && t.dueAt < todayIso();
  }
  protected step(which: 'anterior' | 'siguiente') {
    return `${this.view() === 'mes' ? 'Mes' : 'Semana'} ${which}`;
  }
  protected move(by: number) {
    const dia = this.view() === 'mes' ? addMonths(this.day(), by) : addDays(this.day(), by * 7);
    return this.go({ dia });
  }
  protected go(queryParams: Record<string, string | number | null>) {
    return this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }

  /** Cambia de día al momento y lo deshace si el servidor no lo acepta. */
  protected async drop(event: CdkDragDrop<string, string, TaskView>) {
    const task = event.item.data;
    const dueAt = event.container.data;
    if (dueAt === task.dueAt) return;
    this.place(task.id, dueAt);
    try {
      await this.records.send('PATCH', `/tasks/${task.id}/date`, { dueAt });
      this.toasts.show(`${task.title}: ${dayName(dueAt).toLowerCase()}`);
    } catch (error) {
      this.place(task.id, task.dueAt);
      this.toasts.show(apiMessage(error), 'error');
    }
  }
  private place(id: string, dueAt: string | null) {
    this.data.update((d) => d && { ...d, items: d.items.map((t) => (t.id === id ? { ...t, dueAt } : t)) });
  }
}
