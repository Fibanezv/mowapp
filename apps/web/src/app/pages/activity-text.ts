import { ACTIVITY_LABELS, type ActivityView } from '@mowapp/shared';
import { duration, num, quantity } from '../core/format';

/** Agua o cantidad de una labor. Con varios productos del almacén, cuántos son. */
export function measure(a: ActivityView): string {
  if (a.liters) return `${num(a.liters / 1000)} m³`;
  if (a.quantity) return `${num(a.quantity)} ${a.unit ?? ''}`;
  if (a.inputs.length > 1) return `${a.inputs.length} materiales`;
  return a.inputs[0] ? quantity(a.inputs[0].quantity, a.inputs[0].unit) : '';
}

/** El dato más útil de cada labor: agua, cantidad o tiempo total. */
export const amount = (a: ActivityView) =>
  measure(a) || (a.minutes ? duration(a.minutes * (a.people ?? 1)) : '');

/** Las notas y los productos gastados o, si no hay nada escrito, el tipo de labor. */
export const summary = (a: ActivityView) =>
  [a.notes, a.inputs.map((l) => l.item).join(', ')].filter(Boolean).join('. ') || ACTIVITY_LABELS[a.kind];
