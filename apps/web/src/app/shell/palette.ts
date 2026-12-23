import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  EnvironmentInjector,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import type { PlotView } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { Session } from '../core/session';
import { ThemeService } from '../core/theme';
import { Icon, type IconName } from '../ui/icon';

interface Command {
  label: string;
  hint: string;
  icon: IconName;
  run: () => unknown;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'mw-palette',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-surface rounded-plot block w-xl max-w-[calc(100vw-2rem)] overflow-hidden' },
  template: `
    <div class="border-line flex items-center gap-3 border-b px-4">
      <mw-icon name="search" />
      <input
        class="h-16 w-full bg-transparent text-lg outline-none"
        placeholder="Ir a una finca, parcela, página o acción"
        aria-label="Buscar"
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        [attr.aria-activedescendant]="results().length ? 'cmd-' + active() : null"
        [value]="query()"
        (input)="search($event)"
        (keydown)="key($event)"
      />
    </div>
    <ul id="palette-list" role="listbox" aria-label="Resultados" class="max-h-[50vh] overflow-auto p-2">
      @for (c of results(); track $index; let i = $index) {
        <!-- El teclado se gestiona desde el campo de búsqueda. -->
        <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
        <li
          role="option"
          class="rounded-plot flex min-h-12 cursor-pointer items-center gap-3 px-3"
          [id]="'cmd-' + i"
          [class.bg-accent]="i === active()"
          [class.text-on-accent]="i === active()"
          [attr.aria-selected]="i === active()"
          (pointermove)="active.set(i)"
          (click)="run(c)"
        >
          <mw-icon [name]="c.icon" />
          <span class="font-semibold">{{ c.label }}</span>
          <span class="ml-auto text-sm opacity-75">{{ c.hint }}</span>
        </li>
      } @empty {
        <li class="text-ink-2 p-4">
          {{ farm.board.isLoading() ? 'Cargando parcelas…' : 'No hay nada con ese nombre.' }}
        </li>
      }
    </ul>
  `,
})
export class Palette {
  private readonly ref = inject(DialogRef);
  private readonly router = inject(Router);
  protected readonly farm = inject(Farm);
  private readonly theme = inject(ThemeService);
  private readonly session = inject(Session);
  private readonly injector = inject(EnvironmentInjector);
  protected readonly query = signal('');
  protected readonly active = signal(0);
  /** Intro pulsado antes de que lleguen las parcelas: se ejecuta en cuanto haya resultado. */
  private readonly waiting = signal(false);

  private readonly commands = computed<Command[]>(() => [
    { label: 'Panel', hint: 'Página', icon: 'panel', run: () => this.router.navigate(['/']) },
    { label: 'Agenda', hint: 'Página', icon: 'agenda', run: () => this.router.navigate(['/agenda']) },
    { label: 'Parcelas', hint: 'Página', icon: 'plots', run: () => this.router.navigate(['/campo']) },
    ...(
      [
        ['Cultivos', '/campo/cultivos'],
        ['Campañas', '/campo/campanas'],
        ['Fincas', '/campo/fincas'],
        ['Todas las labores', '/labores/todas'],
        ['Todas las cosechas', '/cosechas/todas'],
        ['Movimientos', '/almacen/movimientos'],
        ['Lotes', '/almacen/lotes'],
        ...(this.session.can('sales.view')
          ? ([
              ['Clientes', '/ventas/clientes'],
              ['Resumen de ventas', '/ventas/resumen'],
            ] as const)
          : []),
        ...(this.session.can('costs.manage')
          ? ([
              ['Gastos', '/costes/gastos'],
              ['Compras', '/costes/compras'],
              ['Proveedores', '/costes/proveedores'],
            ] as const)
          : []),
      ] as const
    ).map(([label, path]) => ({
      label,
      hint: 'Página',
      icon: 'right' as const,
      run: () => this.router.navigate([path]),
    })),
    ...(this.session.can('activities.register')
      ? [{ label: 'Anotar labor', hint: 'Acción', icon: 'plus' as const, run: () => this.edit('activity') }]
      : []),
    ...(this.session.can('tasks.manage')
      ? [{ label: 'Nueva tarea', hint: 'Acción', icon: 'plus' as const, run: () => this.edit('task') }]
      : []),
    ...(this.session.can('sales.manage')
      ? [{ label: 'Nuevo pedido', hint: 'Acción', icon: 'plus' as const, run: () => this.newOrder() }]
      : []),
    ...(this.session.can('costs.manage')
      ? [
          {
            label: 'Anotar gasto',
            hint: 'Acción',
            icon: 'plus' as const,
            run: () => this.newCost('expense'),
          },
          {
            label: 'Nueva compra',
            hint: 'Acción',
            icon: 'plus' as const,
            run: () => this.newCost('purchase'),
          },
          {
            label: 'Costes',
            hint: 'Página',
            icon: 'payments' as const,
            run: () => this.router.navigate(['/costes']),
          },
        ]
      : []),
    ...(this.session.can('sales.view')
      ? [
          {
            label: 'Ventas',
            hint: 'Página',
            icon: 'sales' as const,
            run: () => this.router.navigate(['/ventas']),
          },
        ]
      : []),
    { label: 'Almacén', hint: 'Página', icon: 'stock', run: () => this.router.navigate(['/almacen']) },
    { label: 'Labores', hint: 'Página', icon: 'work', run: () => this.router.navigate(['/labores']) },
    { label: 'Cosechas', hint: 'Página', icon: 'harvest', run: () => this.router.navigate(['/cosechas']) },
    { label: 'Empresa', hint: 'Página', icon: 'company', run: () => this.router.navigate(['/empresa']) },
    ...(this.session.can('team.manage')
      ? [
          {
            label: 'Equipo',
            hint: 'Página',
            icon: 'team' as const,
            run: () => this.router.navigate(['/equipo']),
          },
        ]
      : []),
    { label: 'Mi cuenta', hint: 'Página', icon: 'person', run: () => this.router.navigate(['/cuenta']) },
    ...(this.farm.many()
      ? this.farm.sites().map((s) => ({
          label: s.name,
          hint: s.id === 'none' ? 'Parcelas' : 'Finca',
          icon: 'plots' as const,
          run: () => {
            this.farm.chooseFarm(s.id);
            return this.router.navigate(['/campo']);
          },
        }))
      : []),
    ...this.farm.plots().map((p) => ({
      label: p.name,
      hint: [p.crop ?? 'Sin cultivo', this.farm.many() && this.farmName(p)].filter(Boolean).join(', '),
      icon: 'plots' as const,
      run: () => {
        this.farm.plotId.set(p.id);
        return this.router.navigate(['/campo']);
      },
    })),
    {
      label: this.theme.theme() === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
      hint: 'Acción',
      icon: this.theme.theme() === 'dark' ? 'sun' : 'moon',
      run: () => this.theme.toggle(),
    },
  ]);
  protected readonly results = computed(() => {
    const words = plain(this.query()).split(/\s+/).filter(Boolean);
    return this.commands().filter((c) => words.every((w) => plain(`${c.label} ${c.hint}`).includes(w)));
  });

  constructor() {
    effect(() => {
      const first = this.results()[0];
      if (this.waiting() && first) untracked(() => this.run(first));
    });
  }

  private farmName(plot: PlotView) {
    return this.farm.sites().find((s) => s.plots.includes(plot))?.name;
  }

  /** Los formularios se cargan al usarlos, para no pesar en el arranque. */
  private async edit(what: 'activity' | 'task') {
    const { injector } = this;
    const { Editors } = await import('../pages/editors');
    await injector.get(Editors)[what]();
  }
  private async newOrder() {
    const { injector } = this;
    const { SalesEditors } = await import('../pages/sales-editors');
    await injector.get(SalesEditors).order();
  }
  private async newCost(what: 'expense' | 'purchase') {
    const { injector } = this;
    const { CostsEditors } = await import('../pages/costs-editors');
    await injector.get(CostsEditors)[what]();
  }

  protected search(e: Event) {
    this.waiting.set(false);
    this.query.set((e.target as HTMLInputElement).value);
    this.active.set(0);
  }
  protected key(e: KeyboardEvent) {
    const n = this.results().length;
    if (!n) {
      if (e.key === 'Enter' && this.farm.board.isLoading()) this.waiting.set(true);
      return;
    }
    if (e.key === 'ArrowDown') this.active.update((i) => (i + 1) % n);
    else if (e.key === 'ArrowUp') this.active.update((i) => (i - 1 + n) % n);
    else if (e.key === 'Enter') this.run(this.results()[this.active()]!);
    else return;
    e.preventDefault();
    document.getElementById(`cmd-${this.active()}`)?.scrollIntoView({ block: 'nearest' });
  }
  protected run(c: Command) {
    this.ref.close();
    c.run();
  }
}

@Injectable({ providedIn: 'root' })
export class PaletteLauncher {
  private readonly dialog = inject(Dialog);
  private readonly session = inject(Session);
  open() {
    if (!this.session.ready() || this.dialog.openDialogs.length) return;
    this.dialog.open(Palette, { ariaLabel: 'Buscar en Mowapp', autoFocus: 'input' });
  }
}
