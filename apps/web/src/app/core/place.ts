/** Finca o parcela; vacío, toda la empresa. `none`: las parcelas sin finca. */
export interface Place {
  farmId?: string;
  plotId?: string;
}

/** Lo que es de esa finca o parcela. */
export function within<T extends { plotId: string | null; farmId: string | null }>(
  rows: T[],
  { farmId, plotId }: Place,
): T[] {
  if (plotId) return rows.filter((r) => r.plotId === plotId);
  return farmId ? rows.filter((r) => r.plotId && (r.farmId ?? 'none') === farmId) : rows;
}

export const cents = (rows: { paidCents: number; pendingCents: number }[]) =>
  rows.reduce((sum, r) => sum + r.paidCents + r.pendingCents, 0);
