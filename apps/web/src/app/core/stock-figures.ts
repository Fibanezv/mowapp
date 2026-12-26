import { computed, inject, linkedSignal } from '@angular/core';
import type { StockFigure } from '@mowapp/shared';
import { todayIso } from './format';
import { live } from './records';
import { lastYear, type Period } from './series';
import { Session } from './session';

/** Entradas y salidas entre dos fechas. Al cambiarlas, siguen las anteriores hasta que llegan las nuevas. */
export function stockFigures(query: () => (Period & { itemId?: string; lotId?: string }) | null) {
  const session = inject(Session);
  const resource = live<StockFigure[]>(() => {
    const params = query();
    return session.ready() && params
      ? { url: '/api/v1/movements/figures', params: { ...params } }
      : undefined;
  });
  type Shown = { rows: StockFigure[]; range: Period };
  return {
    shown: linkedSignal<Shown | null, Shown | null>({
      source: () => (resource.hasValue() ? { rows: resource.value(), range: query()! } : null),
      computation: (now, before) => now ?? before?.value ?? null,
    }),
    failed: computed(() => resource.status() === 'error'),
    retry: () => void resource.reload(),
  };
}
export const stockYear = () => stockFigures(() => lastYear(todayIso()));
