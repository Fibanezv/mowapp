import { computed } from '@angular/core';
import type { ActivityKind, ActivityView, Page } from '@mowapp/shared';
import { longDate } from '../core/format';
import type { Place } from '../core/place';
import { live } from '../core/records';
import { amount, summary } from './activity-text';

const KINDS: [ActivityKind, string][] = [
  ['labor', 'Última labor'],
  ['riego', 'Último riego'],
  ['insumo', 'Último tratamiento'],
  ['cosecha', 'Última cosecha'],
];

/** Lo último que se hizo en una finca o en una parcela, de cada tipo. Sin sitio no se pide. */
export function lastDone(place: () => Place | null) {
  const lists = KINDS.map(([kind, label]) => ({
    label,
    list: live<Page<ActivityView>>(() => {
      const where = place();
      return where ? { url: '/api/v1/activities', params: { ...where, kind, pageSize: 1 } } : undefined;
    }),
  }));
  return computed(() =>
    lists.flatMap(({ label, list }) => {
      const last = list.hasValue() && list.value().items[0];
      if (!last) return [];
      return [{ label, text: [summary(last), amount(last), longDate(last.date)].filter(Boolean).join(', ') }];
    }),
  );
}
