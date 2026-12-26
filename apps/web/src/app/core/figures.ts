import { computed, inject, linkedSignal } from '@angular/core';
import type { Figures } from '@mowapp/shared';
import { live } from './records';
import type { Period } from './series';
import { Session } from './session';

/** Horas, riego, ventas y costes de unas fechas; sin ellas, no se pide nada. Al cambiarlas, siguen las anteriores hasta que llegan las nuevas. */
export function figures(period: () => Period | null) {
  const session = inject(Session);
  const resource = live<Figures>(() =>
    session.ready() && period() ? { url: '/api/v1/figures', params: { ...period() } } : undefined,
  );
  type Shown = Figures & { range: Period };
  return {
    shown: linkedSignal<Shown | null, Shown | null>({
      source: () => (resource.hasValue() ? { ...resource.value(), range: period()! } : null),
      computation: (now, before) => now ?? before?.value ?? null,
    }),
    failed: computed(() => resource.status() === 'error'),
    retry: () => void resource.reload(),
  };
}
