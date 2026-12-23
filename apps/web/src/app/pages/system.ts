import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CROP_FAMILIES } from '@mowapp/shared';
import { Confirm } from '../ui/confirm';
import { CROP_LABELS, CropSwatch } from '../ui/crop';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';

/** Referencia viva de los componentes; cada módulo nuevo se construye con estas piezas. */
@Component({
  selector: 'mw-system',
  imports: [CropSwatch, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="wide text-3xl md:text-4xl">Sistema visual</h1>
    <p class="text-ink-2 mb-4 max-w-prose">
      Las piezas con las que se construye cada pantalla, en uso real. Cambia entre día y noche para verlas en
      los dos modos.
    </p>

    <section class="grid grid-cols-2 gap-1.5 md:grid-cols-3 xl:grid-cols-6" aria-label="Cultivos">
      @for (f of families; track f) {
        <figure class="bg-surface rounded-plot overflow-hidden">
          <mw-crop-swatch class="h-36 w-full rounded-none!" [family]="f" [span]="20" />
          <figcaption class="px-3 py-2 font-semibold">{{ labels[f] }}</figcaption>
        </figure>
      }
    </section>

    <div class="mt-1.5 grid gap-1.5 lg:grid-cols-3">
      <section class="bg-surface rounded-plot p-5">
        <h2 class="wide mb-3 text-xl">Letra</h2>
        <p class="figure text-6xl">128,4 ha</p>
        <p class="wide mt-3 text-2xl">Titular ancho</p>
        <p class="mt-1">Texto normal para leer con calma, a pleno sol y con prisa.</p>
        <p class="narrow text-ink-2">Texto estrecho para etiquetas con poco sitio.</p>
      </section>
      <section class="bg-surface rounded-plot p-5">
        <h2 class="wide mb-3 text-xl">Acciones y avisos</h2>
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
      <form class="bg-surface rounded-plot p-5" novalidate (submit)="submit($event)">
        <h2 class="wide mb-3 text-xl">Formulario</h2>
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
      <section class="bg-surface rounded-plot p-5">
        <h2 class="wide mb-3 text-xl">Cargando</h2>
        <mw-state kind="loading" />
      </section>
      <section class="bg-surface rounded-plot p-5">
        <h2 class="wide mb-3 text-xl">Vacío</h2>
        <mw-state title="Todavía no hay cosechas" text="Registra la primera y verás aquí sus lotes." />
      </section>
      <section class="bg-surface rounded-plot p-5">
        <h2 class="wide mb-3 text-xl">Error</h2>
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
  protected readonly families = CROP_FAMILIES;
  protected readonly labels = CROP_LABELS;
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
