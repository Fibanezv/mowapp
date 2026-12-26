import { computed, inject, Injectable } from '@angular/core';
import { cropFamily, type CropView, type LandDesign, type PlantingView, type PlotView } from '@mowapp/shared';
import { live } from './records';
import { Session } from './session';

/** Los cultivos en uso, para los filtros y las cifras. */
@Injectable({ providedIn: 'root' })
export class Crops {
  private readonly session = inject(Session);
  readonly resource = live<CropView[]>(() =>
    this.session.ready() ? '/api/v1/crops?archived=false' : undefined,
  );
  readonly list = computed(() => (this.resource.hasValue() ? this.resource.value() : []));
  private readonly designs = computed(
    () => new Map(this.list().flatMap((c) => (c.design ? [[c.name, c.design] as const] : []))),
  );

  /** Cómo se dibuja un cultivo: lo elegido en su ficha o, si no, lo que dice su nombre. */
  coverOf(name: string | null): LandDesign | null {
    return (name && this.designs().get(name)) || cropFamily(name);
  }
}

/** Parcelas donde está ahora un cultivo. Cada una cuenta una vez, aunque tenga varias siembras. */
export function plotsOf(cropId: string, plantings: PlantingView[], plots: PlotView[]): PlotView[] {
  const ids = new Set(
    plantings.filter((p) => p.cropId === cropId && p.status === 'active').map((p) => p.plotId),
  );
  return plots.filter((p) => ids.has(p.id));
}
