import { type CostRow, costTotal } from '@mowapp/shared';

export type CostBy = 'farm' | 'plot' | 'crop';

export interface CostGroup {
  key: string;
  name: string;
  /** Cultivos de la parcela, o parcelas de la finca o del cultivo. */
  detail: string;
  /** Para ver de qué se compone. Vacío al agrupar por cultivo. */
  place: { plotId?: string; farmId?: string };
  labourCents: number;
  inputsCents: number;
  expensesCents: number;
  totalCents: number;
  /** `null` si falta la superficie de alguna parcela. */
  perHaCents: number | null;
}

/** Junta los costes por finca, por parcela o por cultivo, primero lo que más cuesta. */
export function costGroups(rows: CostRow[], by: CostBy): CostGroup[] {
  const groups = new Map<string, CostRow[]>();
  for (const row of rows) {
    const key = by === 'plot' ? row.plotId : by === 'farm' ? (row.farmId ?? 'none') : (row.crop ?? '');
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups]
    .map(([key, list]) => {
      const sum = (cents: (row: CostRow) => number) => list.reduce((all, row) => all + cents(row), 0);
      const areas = [...new Map(list.map((row) => [row.plotId, row.areaHa])).values()];
      const area = areas.every((ha) => ha) ? areas.reduce<number>((all, ha) => all + ha!, 0) : 0;
      const totalCents = sum(costTotal);
      const names = list.map((row) => (by === 'plot' ? row.crop : row.plotName)).filter((n) => n !== null);
      return {
        key,
        name:
          by === 'plot'
            ? list[0]!.plotName
            : by === 'farm'
              ? (list[0]!.farmName ?? 'Sin finca')
              : key || 'Sin indicar el cultivo',
        detail: [...new Set(names)].join(', '),
        place: by === 'plot' ? { plotId: key } : by === 'farm' ? { farmId: key } : {},
        labourCents: sum((row) => row.labourCents),
        inputsCents: sum((row) => row.inputsCents),
        expensesCents: sum((row) => row.expensesCents),
        totalCents,
        perHaCents: area ? Math.round(totalCents / area) : null,
      };
    })
    .sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name, 'es'));
}
