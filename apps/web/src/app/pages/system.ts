import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CROP_FAMILIES, type CropFamily } from '@mowapp/shared';
import { type PlotShape, SAMPLE_PLOT } from '../core/series';
import { Confirm } from '../ui/confirm';
import type { Good } from '../art/goods';
import { SCENES } from '../art/scenes';
import { Goods } from '../ui/goods';
import { Icon, ICON_NAMES } from '../ui/icon';
import { Mark } from '../ui/mark';
import { PlotPlan } from '../ui/plot-drawing';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';

const NAMES: Record<CropFamily, string> = {
  encinar: 'Encinas',
  olivar: 'Olivar',
  almendro: 'Almendros',
  frutales: 'Frutales',
  vina: 'Viña',
  lavanda: 'Aromáticas',
  cereal: 'Cereal',
  maiz: 'Maíz',
  girasol: 'Girasol',
  patata: 'Patata',
  huerta: 'Huerta',
  invernadero: 'Invernadero',
  pradera: 'Pradera',
  barbecho: 'Barbecho',
  monte: 'Monte',
  otro: 'Otro cultivo',
};

function sample(family: CropFamily | null): PlotShape {
  const corners: [number, number][] = [
    [0, 2],
    [22, 0],
    [25, 15],
    [2, 17],
  ];
  return {
    plot: { ...SAMPLE_PLOT, id: family ?? '', name: family ? NAMES[family] : 'Sin cultivo' },
    family,
    corners,
    points: corners.join(' '),
    cx: 12,
    cy: 8,
    width: 25,
    angle: -5,
  };
}

/** Referencia viva de los componentes; cada módulo nuevo se construye con estas piezas. */
@Component({
  selector: 'mw-system',
  imports: [Goods, PlotPlan, Icon, Mark, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="title text-2xl">Componentes</h1>
    <p class="text-ink-2 mt-1 mb-5 max-w-prose">Piezas comunes a todas las pantallas.</p>

    <section class="panel mb-4 flex flex-wrap items-center gap-x-10 gap-y-4 p-5" aria-label="Marca">
      <p class="title flex items-center gap-4 text-3xl"><mw-mark [size]="64" />Mowapp</p>
      <div class="flex items-end gap-4">
        @for (s of [48, 28, 24, 16]; track s) {
          <mw-mark [size]="s" />
        }
      </div>
      <img src="icon-192.png" alt="Icono de la aplicación en el móvil" width="64" height="64" />
    </section>

    <section
      class="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      aria-label="Dibujo de cultivos"
    >
      @for (s of samples; track s.family) {
        <figure class="panel p-3">
          <mw-plot-plan class="h-32" [shape]="s" />
          <figcaption class="mt-2 flex items-center gap-3 text-sm font-medium">
            <mw-plot-plan class="h-11 w-14" [shape]="s" [scale]="3" />{{ s.plot.name }}
          </figcaption>
        </figure>
      }
    </section>

    <section class="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Ilustraciones">
      @for (name of scenes; track name) {
        <div class="panel p-4"><mw-scene class="w-full" [name]="name" /></div>
      }
    </section>

    <section class="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Dibujo de artículos">
      @for (g of stored; track g.name) {
        <figure class="panel overflow-hidden">
          <mw-goods class="h-28" [item]="g" />
          <figcaption class="flex items-center gap-3 p-3 text-sm font-medium">
            <mw-goods class="rounded-plot size-12" close [item]="g" />{{ g.name }}
          </figcaption>
        </figure>
      }
    </section>

    <section class="panel mt-4 flex flex-wrap gap-5 p-5" aria-label="Iconos">
      @for (name of icons; track name) {
        <mw-icon [name]="name" [size]="24" />
      }
    </section>

    <div class="mt-4 grid gap-4 lg:grid-cols-3">
      <section class="panel p-5">
        <h2 class="title mb-3">Letra</h2>
        <p class="figure text-3xl">128,4 ha</p>
        <p class="title mt-3 text-lg">Título</p>
        <p class="mt-1">Texto normal de la aplicación.</p>
      </section>
      <section class="panel p-5">
        <h2 class="title mb-3">Acciones y avisos</h2>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" (click)="toasts.show('Labor guardada')">Guardar labor</button>
          <button
            class="btn btn-quiet"
            (click)="toasts.show('No hay conexión. Lo que has escrito sigue aquí.', 'error')"
          >
            Probar un error
          </button>
          <button class="btn btn-quiet" (click)="ask()">
            <mw-icon name="trash" [size]="18" />Archivar parcela
          </button>
          <button class="btn btn-quiet" disabled>Sin permiso</button>
        </div>
        <p class="text-ink-2 mt-3">Archivar abre una confirmación de muestra: no cambia ningún dato.</p>
      </section>
      <form class="panel p-5" novalidate (submit)="submit($event)">
        <h2 class="title mb-3">Formulario</h2>
        <label class="mb-1 block font-semibold" for="demo-area">Superficie en hectáreas</label>
        <input
          id="demo-area"
          class="field"
          inputmode="decimal"
          aria-describedby="demo-help"
          [value]="area()"
          [attr.aria-invalid]="!!error()"
          (input)="type($event)"
          (blur)="touched.set(true)"
        />
        <p
          id="demo-help"
          class="mt-1 min-h-6 text-sm"
          [class.text-danger]="error()"
          [class.font-semibold]="error()"
        >
          {{ error() || 'Por ejemplo, 2,35' }}
        </p>
        <button class="btn btn-primary mt-2">Comprobar</button>
      </form>
      <section class="panel p-5">
        <h2 class="title mb-3">Cargando</h2>
        <mw-state kind="loading" />
      </section>
      <section class="panel p-5">
        <h2 class="title mb-3">Vacío</h2>
        <mw-state title="Todavía no hay cosechas" text="Registra la primera y verás aquí sus lotes.">
          <mw-scene name="harvest" />
        </mw-state>
      </section>
      <section class="panel p-5">
        <h2 class="title mb-3">Error</h2>
        <mw-state
          kind="error"
          title="No se ha podido cargar"
          text="Comprueba la conexión."
          action="Reintentar"
          (act)="toasts.show('Reintento de muestra')"
        />
      </section>
    </div>
  `,
})
export class SystemPage {
  protected readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  protected readonly samples = [...CROP_FAMILIES, null].map((family) => sample(family));
  protected readonly stored: Good[] = [
    { name: 'Trufa negra', category: 'cosecha', unit: 'kg', crop: 'Encina micorrizada' },
    { name: 'Uva', category: 'cosecha', unit: 'kg', crop: 'Viña' },
    { name: 'Tomate', category: 'cosecha', unit: 'kg', crop: 'Tomate' },
    { name: 'Trigo', category: 'cosecha', unit: 't', crop: 'Trigo' },
    { name: 'Abono', category: 'insumo', unit: 'kg', crop: null },
    { name: 'Gasóleo', category: 'insumo', unit: 'l', crop: null },
    { name: 'Cuerda', category: 'insumo', unit: 'rollos', crop: null },
    { name: 'Tijeras', category: 'material', unit: 'uds', crop: null },
  ];
  protected readonly scenes = SCENES;
  protected readonly icons = ICON_NAMES;
  protected readonly area = signal('');
  protected readonly touched = signal(false);
  protected readonly error = computed(() => {
    if (!this.touched()) return '';
    const n = Number(this.area().replace(',', '.'));
    if (!this.area().trim()) return 'Escribe la superficie';
    return n > 0 && n < 10_000 ? '' : 'Tiene que ser un número mayor que cero';
  });

  protected type(e: Event) {
    this.area.set((e.target as HTMLInputElement).value);
  }
  protected submit(e: Event) {
    e.preventDefault();
    this.touched.set(true);
    if (this.error()) document.getElementById('demo-area')?.focus();
    else this.toasts.show('Dato correcto');
  }
  protected async ask() {
    const yes = await this.confirm.ask({
      title: '¿Archivar «La Umbría»?',
      text: 'Dejará de salir en el plano. Conserva su historial y puedes recuperarla.',
      action: 'Archivar',
    });
    if (yes) this.toasts.show('Confirmación de muestra');
  }
}
