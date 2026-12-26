/** Finca, parcela o cultivo; vacío, toda la empresa. `none`: las parcelas sin finca. */
export interface Place {
  farmId?: string;
  plotId?: string;
  cropId?: string;
}

/** Lo que es de esa finca o parcela y de ese cultivo. */
export function within<T extends { plotId: string | null; farmId: string | null; cropId?: string | null }>(
  rows: T[],
  { farmId, plotId, cropId }: Place,
): T[] {
  return rows.filter(
    (r) =>
      (!cropId || r.cropId === cropId) &&
      (plotId ? r.plotId === plotId : !farmId || (r.plotId && (r.farmId ?? 'none') === farmId)),
  );
}

export const cents = (rows: { paidCents: number; pendingCents: number }[]) =>
  rows.reduce((sum, r) => sum + r.paidCents + r.pendingCents, 0);
