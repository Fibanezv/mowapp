import type { CostRow, CostSummary, ExpenseCategory, GeneralCost } from '@mowapp/shared';
import { labourCents, live, spentCents, unpaidHours, usedIn } from '../../common/mappers.js';
import type { PrismaService } from '../../common/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

const plot = {
  select: { id: true, name: true, areaHa: true, farm: { select: { id: true, name: true } } },
} as const;
const planting = { select: { crop: { select: { id: true, name: true } } } } as const;

/** Algo que ha costado dinero un día: de una parcela o general. */
export type CostEntry = { date: Date; cents: number } & (
  | {
      plot: Prisma.PlotGetPayload<typeof plot>;
      crop: { id: string; name: string } | null;
      kind: Extract<keyof CostRow, `${string}Cents`>;
    }
  | { plot: null; kind: GeneralCost }
);

/**
 * Lo que ha costado un periodo. Un producto cuenta cuando se gasta, no cuando se compra; de las compras
 * solo se suman los conceptos que no entran en el almacén. Lo vendido no aparece: no es un coste del campo.
 */
export async function readCosts(
  db: PrismaService,
  organizationId: string,
  dates: { gte?: Date; lte?: Date },
): Promise<{ entries: CostEntry[]; missing: CostSummary['missing'] }> {
  const [activities, expenses, loose, purchased] = await Promise.all([
    db.activity.findMany({
      where: { organizationId, performedAt: dates },
      include: { plot, planting, movements: { where: live, include: { item: true } } },
    }),
    db.expense.findMany({ where: { organizationId, date: dates }, include: { plot, planting } }),
    db.stockMovement.findMany({
      where: {
        organizationId,
        performedAt: dates,
        kind: { in: ['salida', 'ajuste'] },
        delta: { lt: 0 },
        sourceActivityId: null,
        orderId: null,
        ...live,
      },
      include: { item: true },
    }),
    db.purchaseLine.findMany({
      where: {
        inventoryItemId: null,
        purchase: { organizationId, status: 'received', receivedAt: dates },
      },
      select: { totalCents: true, purchase: { select: { receivedAt: true } } },
    }),
  ]);

  const entries: CostEntry[] = [
    ...activities.flatMap((a): CostEntry[] => {
      const from = { date: a.performedAt, plot: a.plot, crop: a.planting?.crop ?? null };
      return [
        { ...from, kind: 'labourCents', cents: labourCents(a) },
        { ...from, kind: 'inputsCents', cents: spentCents(usedIn(a.movements)) },
      ];
    }),
    ...expenses.map((e): CostEntry =>
      e.plot
        ? {
            date: e.date,
            plot: e.plot,
            crop: e.planting?.crop ?? null,
            kind: 'expensesCents',
            cents: e.amountCents,
          }
        : { date: e.date, plot: null, kind: e.category as ExpenseCategory, cents: e.amountCents },
    ),
    ...loose.map((m): CostEntry => ({
      date: m.performedAt,
      plot: null,
      kind: 'almacen',
      cents: spentCents([m]),
    })),
    ...purchased.map((l): CostEntry => ({
      date: l.purchase.receivedAt!,
      plot: null,
      kind: 'compras',
      cents: l.totalCents,
    })),
  ];
  // La cosecha no se compra: que no tenga coste es lo normal.
  const unpriced = [...activities.flatMap((a) => usedIn(a.movements)), ...loose].filter(
    (m) => !m.unitCost && m.item.category !== 'cosecha',
  );
  const items = new Map(unpriced.map(({ item }) => [item.id, { id: item.id, name: item.name }]));
  return {
    entries: entries.filter((e) => e.cents),
    missing: { activities: activities.filter(unpaidHours).length, items: [...items.values()] },
  };
}
