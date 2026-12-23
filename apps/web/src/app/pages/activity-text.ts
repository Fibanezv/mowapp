import type { ActivityView } from '@mowapp/shared';
import { duration, num } from '../core/format';

/** El dato más útil de cada labor: agua, cantidad o tiempo total. */
export function amount(a: ActivityView): string {
  if (a.liters) return `${num(a.liters / 1000)} m³`;
  if (a.quantity) return `${num(a.quantity)} ${a.unit ?? ''}`;
  return a.minutes ? duration(a.minutes * (a.people ?? 1)) : '';
}
