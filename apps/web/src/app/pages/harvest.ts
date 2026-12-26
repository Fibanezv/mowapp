import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { ActivityView, LotView, Page } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { duration, longDate, money, num } from '../core/format';
import { live, Records } from '../core/records';
import { CropTexture } from '../ui/crop-texture';
import { Icon } from '../ui/icon';
import { type Part, Split } from '../ui/split';
import { State } from '../ui/state';
import { ActivityList } from './activity-list';
import { Editors } from './editors';
import { LotCards } from './lot-cards';
import { MovementList } from './movement-list';

/** Ficha de una cosecha: qué se recogió, a dónde fue y en qué lotes está. */
@Component({
  selector: 'mw-harvest',
  imports: [ActivityList, CropTexture, Icon, LotCards, MovementList, RouterLink, Split, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="text-ink-2 -mt-1 mb-3 inline-flex min-h-11 items-center gap-1 font-medium"
      routerLink="/campo/cosechas/detalle"
      ><mw-icon name="left" [size]="18" />Cosechas</a
    >
    @if (harvest(); as h) {
      <section [attr.aria-label]="'Cosecha del ' + longDate(h.date)">
        <header class="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <mw-crop-texture class="rounded-plot size-12 shrink-0" [crop]="h.crop" [scale]="2.4" />
            <div class="min-w-0">
              <h1 class="title text-2xl break-words">{{ h.crop ?? 'Cosecha' }}</h1>
              <p class="text-ink-2">{{ h.plotName }}, {{ longDate(h.date) }}</p>
            </div>
          </div>
          @if (h.editable) {
            <button class="btn btn-quiet" (click)="edit(h)">
              <mw-icon name="edit" [size]="18" />Editar cosecha
            </button>
          }
        </header>
        <div class="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
          <section class="panel flex flex-col p-5" aria-label="A dónde fue">
            <h2 class="title">Cantidad recogida</h2>
            <p class="figure mt-1 text-4xl">{{ h.quantity ? amount(h.quantity) : 'Sin cantidad' }}</p>
            @if (yield(); as y) {
              <p class="text-ink-2 mt-1">{{ y }}</p>
            }
            @if (h.quantity) {
              <h3 class="mt-6 mb-3 font-semibold">A dónde fue</h3>
              <mw-split [parts]="parts()" />
              @if (h.editable && h.stored < h.quantity) {
                <div class="mt-auto pt-5">
                  <button class="btn btn-primary" (click)="edit(h)">Guardar en el almacén</button>
                </div>
              }
            }
          </section>
          <section class="panel p-5" aria-label="Datos de la cosecha">
            <h2 class="title mb-2">Datos</h2>
            <dl class="text-sm">
              <div class="border-line flex items-center justify-between gap-4 border-b">
                <dt class="text-ink-2">Parcela</dt>
                <dd class="min-w-0 text-right font-medium">
                  <a
                    class="inline-flex min-h-11 items-center underline underline-offset-4"
                    [routerLink]="['/campo/parcelas', h.plotId]"
                    >{{ h.plotName }}</a
                  >
                </dd>
              </div>
              @for (f of facts(); track f[0]) {
                <div class="border-line flex justify-between gap-4 border-b py-2.5 last:border-0">
                  <dt class="text-ink-2 shrink-0">{{ f[0] }}</dt>
                  <dd class="min-w-0 text-right font-medium break-words">{{ f[1] }}</dd>
                </div>
              }
            </dl>
            @if (h.notes) {
              <p class="border-line border-t pt-3 text-sm whitespace-pre-line">{{ h.notes }}</p>
            }
          </section>
        </div>
        @if (h.stored) {
          <div class="mb-6 grid items-start gap-4" [class.lg:grid-cols-[1fr_1.7fr]]="oneLot()">
            @if (lots.hasValue() && lots.value().total) {
              <mw-lot-cards label="Lotes de esta cosecha" [alone]="oneLot()" [lots]="lots.value().items" />
            }
            <section class="panel" aria-labelledby="entradas">
              <h2 id="entradas" class="title border-line border-b px-5 py-4">Entradas en el almacén</h2>
              <mw-movements [activityId]="h.id" />
            </section>
          </div>
        }
        <h2 class="title mb-3 text-lg">Cosechas en {{ h.plotName }}</h2>
        <mw-activity-list class="panel" harvests [filters]="same()" />
      </section>
    } @else {
      <h1 class="title mb-4 text-2xl">Cosecha</h1>
      @if (resource.status() === 'error') {
        <mw-state
          class="panel p-5"
          kind="error"
          title="No se ha podido abrir esta cosecha"
          text="Puede que se haya eliminado o que falle la conexión."
          action="Reintentar"
          (act)="resource.reload()"
        />
      } @else if (resource.hasValue()) {
        <mw-state class="panel p-5" title="Esta labor no es una cosecha" />
      } @else {
        <mw-state class="panel p-5" kind="loading" />
      }
    }
  `,
})
export class HarvestPage {
  readonly id = input.required<string>();
  private readonly farm = inject(Farm);
  private readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly router = inject(Router);
  protected readonly longDate = longDate;
  protected readonly resource = live<ActivityView>(() => `/api/v1/activities/${this.id()}`);
  protected readonly harvest = computed(() => {
    const row = this.resource.hasValue() ? this.resource.value() : null;
    return row?.kind === 'cosecha' ? row : null;
  });
  protected readonly lots = live<Page<LotView>>(() =>
    this.harvest()?.stored ? `/api/v1/lots?activityId=${this.id()}&state=all` : undefined,
  );
  /** Con uno solo, sus entradas van a su lado. */
  protected readonly oneLot = computed(() => this.lots.hasValue() && this.lots.value().total === 1);
  protected readonly same = computed(() => ({ plotId: this.harvest()!.plotId }));
  protected readonly yield = computed(() => {
    const h = this.harvest()!;
    const area = this.farm.plots().find((p) => p.id === h.plotId)?.areaHa;
    return area && h.unit?.toLowerCase() === 'kg' && h.quantity ? this.farm.perArea(h.quantity, area) : '';
  });
  protected readonly parts = computed((): Part[] => {
    const h = this.harvest()!;
    const rest = +(h.quantity! - h.stored).toFixed(3);
    return [
      { name: 'Almacén', value: h.stored, text: this.amount(h.stored) },
      h.destination
        ? { name: h.destination, value: rest, text: this.amount(rest), tone: 'out' }
        : { name: 'Sin destino anotado', value: rest, text: this.amount(rest), tone: 'unknown' },
    ];
  });
  protected readonly facts = computed(() => {
    const h = this.harvest()!;
    const cost = h.cost && h.cost.labourCents + h.cost.inputsCents;
    const rows: [string, string | null | false | 0][] = [
      ['Cultivo', h.crop],
      ['Fecha', longDate(h.date)],
      ['Calidad', h.quality],
      ['Destino', h.destination],
      ['Tiempo', h.minutes && duration(h.minutes * (h.people ?? 1))],
      ['Personas', h.people && num(h.people)],
      ['Coste', !!cost && money(cost)],
      ['La anotó', h.author],
    ];
    return rows.filter(([, value]) => value);
  });

  protected amount(n: number) {
    return `${num(n, 3)} ${this.harvest()!.unit ?? ''}`.trim();
  }
  protected async edit(h: ActivityView) {
    if (!(await this.editors.activity(h))) return;
    // Guardar y eliminar cierran igual el formulario: si ya no existe, se vuelve a la lista.
    const left = await this.records.get<ActivityView>(`/activities/${h.id}`).catch(() => null);
    if (!left) await this.router.navigate(['/campo/cosechas/detalle']);
  }
}
