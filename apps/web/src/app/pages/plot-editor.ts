import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type FarmView,
  type Irrigation,
  IRRIGATION_LABELS,
  IRRIGATIONS,
  type PlotInput,
  plotInput,
  type PlotView,
  type Position,
  ringArea,
  ringProblem,
} from '@mowapp/shared';
import { Farm } from '../core/farm';
import { fieldNumber } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { DesignPicker } from '../ui/design-picker';
import { Field, Form } from '../ui/form';
import { Icon } from '../ui/icon';
import { PlotMap } from '../ui/plot-map';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';

const EMPTY = {
  name: '',
  farmId: '',
  location: '',
  area: '',
  irrigation: '' as Irrigation | '',
  soil: '',
  reference: '',
  design: '',
  notes: '',
};

/** Alta y edición de una parcela, con su contorno sobre el mapa. */
@Component({
  selector: 'mw-plot-editor',
  imports: [DesignPicker, Field, Icon, PlotMap, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="back()" class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium"
      ><mw-icon name="left" [size]="18" />{{
        finca() ? 'Volver a la finca' : id() ? 'Volver a la parcela' : 'Parcelas'
      }}</a
    >
    <h1 class="title mb-5 text-2xl">{{ id() ? 'Editar parcela' : 'Nueva parcela' }}</h1>
    @if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se han podido cargar las parcelas"
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else if (!farm.data()) {
      <mw-state kind="loading" />
    } @else if (id() && !plot()) {
      <mw-state
        title="Esta parcela no existe o está archivada"
        text="Recupérala desde la lista de parcelas."
      />
    } @else if (started()) {
      <form
        class="grid items-start gap-4 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_26rem]"
        novalidate
        (submit)="submit($event)"
      >
        <mw-plot-map
          class="panel h-[26rem] lg:sticky lg:top-22 lg:h-[calc(100dvh-14rem)] lg:min-h-[28rem]"
          [(ring)]="ring"
          [others]="others()"
        />
        <div class="panel grid gap-4 p-5">
          <mw-field
            label="Nombre"
            [value]="values().name"
            (valueChange)="set('name', $event)"
            [error]="form.error('name')"
          />
          <mw-field
            label="Finca"
            [options]="farms()"
            [value]="values().farmId"
            (valueChange)="set('farmId', $event)"
            [error]="form.error('farmId')"
          />
          <mw-field
            [label]="'Superficie (' + (metres() ? 'm²' : 'ha') + ')'"
            type="decimal"
            [hint]="areaHint()"
            [value]="values().area"
            (valueChange)="set('area', $event)"
            [error]="form.error('declaredAreaHa')"
          />
          <mw-field
            label="Riego"
            [options]="irrigations"
            [value]="values().irrigation"
            (valueChange)="set('irrigation', $event)"
            [error]="form.error('irrigation')"
          />
          <mw-design-picker
            kind="land"
            [auto]="auto()"
            [value]="values().design"
            (valueChange)="set('design', $event)"
          />
          <mw-field
            label="Suelo"
            hint="Por ejemplo, arcilloso o franco."
            [value]="values().soil"
            (valueChange)="set('soil', $event)"
            [error]="form.error('soil')"
          />
          <mw-field
            label="Referencia catastral o SIGPAC"
            [value]="values().reference"
            (valueChange)="set('reference', $event)"
            [error]="form.error('reference')"
          />
          <mw-field
            label="Lugar"
            hint="Partida o paraje."
            [value]="values().location"
            (valueChange)="set('location', $event)"
            [error]="form.error('location')"
          />
          <mw-field
            label="Notas"
            type="area"
            [value]="values().notes"
            (valueChange)="set('notes', $event)"
            [error]="form.error('notes')"
          />
          @if (form.error('ring') || form.problem(); as problem) {
            <p class="text-danger font-medium" role="alert">{{ problem }}</p>
          }
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-primary" [disabled]="form.busy()">Guardar parcela</button>
            <a class="btn btn-quiet" [routerLink]="back()">Cancelar</a>
          </div>
        </div>
      </form>
    }
  `,
})
export class PlotEditorPage {
  readonly id = input<string>();
  /** Finca desde cuya ficha se ha abierto. */
  readonly finca = input<string>();
  protected readonly back = computed(() => {
    if (this.finca()) return ['/campo/fincas', this.finca(), 'parcelas'];
    return this.id() ? ['/campo/parcelas', this.id()] : ['/campo/parcelas'];
  });
  protected readonly farm = inject(Farm);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);
  private readonly farmList = live<FarmView[]>(() => '/api/v1/farms');

  protected readonly plot = computed(() => this.farm.plots().find((p) => p.id === this.id()) ?? null);
  protected readonly others = computed(() => this.farm.plots().filter((p) => p.id !== this.id()));
  protected readonly metres = computed(() => this.session.view()?.organization.areaUnit === 'm2');
  protected readonly values = signal(EMPTY);
  protected readonly ring = signal<Position[]>([]);
  protected readonly started = signal(false);
  private initial = '';
  protected readonly form = new Form(plotInput);

  protected readonly farms = computed(() => {
    const list = this.farmList.hasValue() ? this.farmList.value() : [];
    const own = this.plot()?.farmId;
    return [
      { value: '', label: 'Sin finca' },
      ...list.map((f) => ({ value: f.id, label: f.name })),
      ...(own && this.farmList.hasValue() && !list.some((f) => f.id === own)
        ? [{ value: own, label: 'La actual (archivada)' }]
        : []),
    ];
  });
  protected readonly irrigations = [
    { value: '', label: 'Sin anotar' },
    ...IRRIGATIONS.map((value) => ({ value, label: IRRIGATION_LABELS[value] })),
  ];
  /** Sin elegir, la parcela se dibuja como lo que lleva plantado. */
  protected readonly auto = computed(() => ({ crop: this.plot()?.crop ?? null, text: 'Según su cultivo' }));
  protected readonly areaHint = computed(() => {
    const ring = this.ring();
    if (ringProblem(ring)) return 'Vacía, se calcula con el contorno del mapa.';
    const drawn = this.farm.area(ringArea(ring), 2);
    return this.values().area ? `Según el contorno, ${drawn}.` : `Vacía, se usa la del contorno: ${drawn}.`;
  });

  constructor() {
    // Se rellena una sola vez: si la finca se vuelve a pedir, no se pierde lo escrito.
    effect(() => {
      const plot = this.plot();
      if (!this.farm.data() || (this.id() && !plot)) return;
      untracked(() => {
        if (this.started()) return;
        if (plot) {
          this.values.set(this.toValues(plot));
          this.ring.set(plot.ring.slice(0, -1));
        } else {
          // Con una sola finca, la parcela será suya.
          const farms = this.farm.data()!.farms;
          const farmId = this.finca() ?? (farms.length === 1 ? farms[0]!.id : '');
          this.values.update((v) => ({ ...v, farmId: farmId.replace('none', '') }));
        }
        this.initial = this.snapshot();
        this.started.set(true);
      });
    });
  }

  dirty() {
    return this.started() && this.snapshot() !== this.initial;
  }
  private snapshot() {
    return JSON.stringify([this.values(), this.ring()]);
  }

  private toValues(p: PlotView): typeof EMPTY {
    const declared = p.declaredAreaHa;
    return {
      name: p.name,
      farmId: p.farmId ?? '',
      location: p.location ?? '',
      area: fieldNumber(declared !== null && this.metres() ? Math.round(declared * 10_000) : declared),
      irrigation: p.irrigation ?? '',
      soil: p.soil ?? '',
      reference: p.reference ?? '',
      design: p.design ?? '',
      notes: p.notes ?? '',
    };
  }
  protected set(key: keyof typeof EMPTY, value: string) {
    this.values.update((v) => ({ ...v, [key]: value }));
  }

  protected submit(event: Event) {
    const { area, ...rest } = this.values();
    const metres = Number(area.replaceAll('.', '').replace(',', '.'));
    const declaredAreaHa = this.metres() && area.trim() && metres >= 0 ? metres / 10_000 : area;
    return this.form.submit(
      event,
      { ...rest, declaredAreaHa, ring: this.ring() },
      async (data: PlotInput) => {
        const id = this.id();
        const saved = id
          ? await this.records.send<PlotView>('PATCH', `/plots/${id}`, data)
          : await this.records.send<PlotView>('POST', '/plots', data);
        this.initial = this.snapshot();
        this.toasts.show(id ? 'Cambios guardados' : `Parcela añadida: ${saved.name}`);
        await this.router.navigate(this.finca() ? this.back() : ['/campo/parcelas', saved.id]);
      },
    );
  }
}
