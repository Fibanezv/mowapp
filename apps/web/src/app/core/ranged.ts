import { computed, linkedSignal } from '@angular/core';
import { live } from './records';
import type { Period } from './series';

/** Cifras entre dos fechas; sin ellas, no se piden. Al cambiarlas, siguen las anteriores hasta que llegan las nuevas. */
export function ranged<T>(url: string, period: () => Period | null) {
  const resource = live<T>(() => (period() ? { url, params: { ...period() } } : undefined));
  type Shown = { data: T; range: Period };
  return {
    shown: linkedSignal<Shown | null, Shown | null>({
      source: () => (resource.hasValue() ? { data: resource.value(), range: period()! } : null),
      computation: (now, before) => now ?? before?.value ?? null,
    }),
    failed: computed(() => resource.status() === 'error'),
    retry: () => void resource.reload(),
  };
}
