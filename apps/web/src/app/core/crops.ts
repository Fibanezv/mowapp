import { computed, inject, Injectable } from '@angular/core';
import type { CropView, PlantingView, PlotView } from '@mowapp/shared';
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
}

/** Parcelas donde está ahora un cultivo. Cada una cuenta una vez, aunque tenga varias siembras. */
export function plotsOf(cropId: string, plantings: PlantingView[], plots: PlotView[]): PlotView[] {
  const ids = new Set(
    plantings.filter((p) => p.cropId === cropId && p.status === 'active').map((p) => p.plotId),
  );
  return plots.filter((p) => ids.has(p.id));
}
export const areaOf = (plots: PlotView[]) => plots.reduce((sum, p) => sum + (p.areaHa ?? 0), 0);
