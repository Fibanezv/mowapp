import { NgComponentOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  type Type,
  untracked,
  viewChild,
} from '@angular/core';
import { GridStack } from 'gridstack';
import { Farm } from '../core/farm';
import { dayDiff, num } from '../core/format';
import { Confirm } from '../ui/confirm';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { AerialWidget } from '../widgets/aerial';
import { JourneyWidget } from '../widgets/journey';
import { SalesWidget } from '../widgets/sales';
import { SilosWidget } from '../widgets/silos';
import { SkyWidget } from '../widgets/sky';
import { TodayWidget } from '../widgets/today';
import { WaterWidget } from '../widgets/water';
import { WheelWidget } from '../widgets/wheel';

interface Place {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const WIDGETS: Record<string, { label: string; type: Type<unknown> }> = {
  aerial: { label: 'Vista aérea', type: AerialWidget },
  sky: { label: 'Cielo', type: SkyWidget },
  today: { label: 'Hoy en el campo', type: TodayWidget },
  wheel: { label: 'Rueda del año', type: WheelWidget },
  journey: { label: 'Recorrido del lote', type: JourneyWidget },
  sales: { label: 'Ventas', type: SalesWidget },
  water: { label: 'Agua', type: WaterWidget },
  silos: { label: 'Almacén', type: SilosWidget },
};
const DEFAULT: Place[] = [
  { id: 'aerial', x: 0, y: 0, w: 8, h: 8 },
  { id: 'sky', x: 8, y: 0, w: 4, h: 8 },
  { id: 'today', x: 0, y: 8, w: 3, h: 7 },
  { id: 'wheel', x: 3, y: 8, w: 4, h: 7 },
  { id: 'journey', x: 7, y: 8, w: 5, h: 7 },
  { id: 'sales', x: 0, y: 15, w: 4, h: 5 },
  { id: 'water', x: 4, y: 15, w: 3, h: 5 },
  { id: 'silos', x: 7, y: 15, w: 5, h: 5 },
];
const KEY = 'mowapp.panel.v1';

function stored(): Place[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Place[] | null;
    if (Array.isArray(saved))
      return saved.filter((p) => p.id in WIDGETS && [p.x, p.y, p.w, p.h].every(Number.isInteger));
  } catch {
    // Un valor dañado no debe impedir abrir el panel.
  }
  return DEFAULT;
}

@Component({
  selector: 'mw-dashboard',
  imports: [NgComponentOutlet, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .bar {
      background: var(--ink);
      color: var(--surface);
    }
    .editing .grid-stack-item-content {
      box-shadow: 0 0 0 2px var(--ink);
    }
    .grid-stack {
      margin: 0 -3px;
    }
  `,
  template: `
    <header class="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
      <div class="min-w-0 flex-1 basis-72">
        <h1 class="wide text-3xl md:text-4xl">{{ farm.data()?.organization ?? 'Panel' }}</h1>
        <p class="text-ink-2 min-h-6">{{ summary() }}</p>
      </div>
      @if (farm.data()) {
        <div class="flex flex-wrap gap-2">
          @if (editing()) {
            <button class="btn btn-quiet" (click)="reset()">Restablecer</button>
          }
          <button
            [class]="'btn ' + (editing() ? 'btn-primary' : 'btn-quiet')"
            (click)="editing.set(!editing())"
          >
            <mw-icon [name]="editing() ? 'check' : 'edit'" [size]="18" />{{
              editing() ? 'Terminar' : 'Editar panel'
            }}
          </button>
        </div>
      }
    </header>
    @if (editing()) {
      <div class="bg-surface rounded-plot mb-3 flex flex-wrap items-center gap-2 p-3">
        <p class="mr-auto">
          Arrastra por la barra oscura. Con teclado: flechas para mover, Mayús y flechas para cambiar el
          tamaño.
        </p>
        @for (id of missing(); track id) {
          <button class="btn btn-quiet" (click)="add(id)">
            <mw-icon name="plus" [size]="18" />{{ widgets[id]!.label }}
          </button>
        }
      </div>
    }
    @if (farm.data()) {
      <div #grid class="grid-stack" [class.editing]="editing()">
        @for (p of places(); track p.id) {
          <section
            class="grid-stack-item"
            [attr.gs-id]="p.id"
            [attr.gs-x]="p.x"
            [attr.gs-y]="p.y"
            [attr.gs-w]="p.w"
            [attr.gs-h]="p.h"
            gs-min-w="3"
            gs-min-h="4"
            [attr.aria-label]="widgets[p.id]!.label"
          >
            <div class="grid-stack-item-content flex flex-col">
              @if (editing()) {
                <div class="bar flex shrink-0 items-center">
                  <button
                    class="tile-grip flex min-h-11 flex-1 cursor-grab items-center gap-2 px-3 text-left font-semibold"
                    [attr.aria-label]="'Mover ' + widgets[p.id]!.label"
                    (keydown)="nudge($event, p.id)"
                  >
                    <mw-icon name="grip" [size]="18" />{{ widgets[p.id]!.label }}
                  </button>
                  <button
                    class="grid size-11 place-items-center"
                    [attr.aria-label]="'Quitar ' + widgets[p.id]!.label"
                    (click)="remove(p.id)"
                  >
                    <mw-icon name="close" [size]="18" />
                  </button>
                </div>
              }
              <div class="min-h-0 flex-1"><ng-container *ngComponentOutlet="widgets[p.id]!.type" /></div>
            </div>
          </section>
        }
      </div>
      @if (!places().length) {
        <mw-state
          title="El panel está vacío"
          text="Añade widgets o vuelve a la disposición inicial."
          action="Restablecer"
          (act)="reset()"
        />
      }
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se ha podido cargar la finca"
        text="El servidor no responde o faltan los datos de ejemplo."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class DashboardPage {
  protected readonly farm = inject(Farm);
  private readonly confirm = inject(Confirm);
  private readonly injector = inject(Injector);
  private readonly el = viewChild<ElementRef<HTMLElement>>('grid');
  protected readonly widgets = WIDGETS;
  protected readonly places = signal(stored());
  protected readonly editing = signal(false);
  protected readonly missing = computed(() =>
    Object.keys(WIDGETS).filter((id) => !this.places().some((p) => p.id === id)),
  );
  private grid: GridStack | null = null;

  protected readonly summary = computed(() => {
    const d = this.farm.data();
    if (!d) return '';
    const ha = d.plots.reduce((s, p) => s + (p.areaHa ?? 0), 0);
    const late = d.tasks.filter((t) => t.status !== 'done' && t.dueAt && dayDiff(t.dueAt) < 0).length;
    const low = d.stock.filter((s) => s.quantity < s.min).length;
    return [
      `${d.plots.length} parcelas, ${num(ha)} ha`,
      late && `${late} ${late === 1 ? 'tarea atrasada' : 'tareas atrasadas'}`,
      low && `${low} ${low === 1 ? 'producto' : 'productos'} bajo mínimo`,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  constructor() {
    effect(() => {
      if (this.el()) untracked(() => this.build());
    });
    effect(() => this.grid?.setStatic(!this.editing()));
    inject(DestroyRef).onDestroy(() => this.grid?.destroy(false));
  }

  private build() {
    const el = this.el()?.nativeElement;
    if (!el) return;
    this.grid?.destroy(false);
    const grid = GridStack.init(
      {
        column: 12,
        cellHeight: 66,
        margin: 3,
        staticGrid: !this.editing(),
        draggable: { handle: '.tile-grip' },
        columnOpts: { breakpointForWindow: true, breakpoints: [{ w: 1023, c: 1 }] },
      },
      el,
    );
    if (!grid) return;
    grid.on('change', () => this.save());
    this.grid = grid;
  }

  /** La disposición de una sola columna del móvil no sustituye a la de escritorio. */
  private save() {
    if (!this.grid || this.grid.getColumn() !== 12) return;
    const places = this.grid.engine.nodes.map((n) => ({
      id: String(n.id),
      x: n.x ?? 0,
      y: n.y ?? 0,
      w: n.w ?? 4,
      h: n.h ?? 4,
    }));
    localStorage.setItem(KEY, JSON.stringify(places));
  }

  private replace(places: Place[]) {
    this.grid?.destroy(false);
    this.grid = null;
    this.places.set(places);
    localStorage.setItem(KEY, JSON.stringify(places));
    afterNextRender(() => this.build(), { injector: this.injector });
  }

  /** Lee lo guardado, no la señal: la rejilla mueve los widgets sin pasar por Angular. */
  protected remove(id: string) {
    this.replace(stored().filter((p) => p.id !== id));
  }
  protected add(id: string) {
    const now = stored();
    const base = DEFAULT.find((p) => p.id === id)!;
    this.replace([...now, { ...base, x: 0, y: Math.max(0, ...now.map((p) => p.y + p.h)) }]);
  }
  protected async reset() {
    const yes = await this.confirm.ask({
      title: '¿Volver a la disposición inicial?',
      text: 'Se pierde el orden y el tamaño que has dado a los widgets. Los datos de la finca no cambian.',
      action: 'Restablecer',
    });
    if (yes) this.replace(DEFAULT);
  }
  protected nudge(e: KeyboardEvent, id: string) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const node = this.grid?.engine.nodes.find((n) => n.id === id);
    if (!step || !node?.el) return;
    e.preventDefault();
    const [dx = 0, dy = 0] = step;
    this.grid?.update(
      node.el,
      e.shiftKey
        ? { w: Math.max(3, (node.w ?? 3) + dx), h: Math.max(4, (node.h ?? 4) + dy) }
        : { x: Math.max(0, (node.x ?? 0) + dx), y: Math.max(0, (node.y ?? 0) + dy) },
    );
  }
}
