import { can, hoursArePaid } from '@mowapp/shared';
import type {
  ActivityKind,
  ActivityView,
  CampaignView,
  CropView,
  ExpenseCategory,
  ExpenseView,
  FarmDesign,
  FarmView,
  GoodsDesign,
  Irrigation,
  ItemCategory,
  ItemView,
  LandDesign,
  LotView,
  MovementKind,
  MovementView,
  OrderDetail,
  OrderStatus,
  OrderView,
  PaymentMethod,
  PlantingStatus,
  PlantingView,
  PlotView,
  Position,
  Priority,
  PurchaseDetail,
  PurchaseStatus,
  PurchaseView,
  Repeat,
  Role,
  TaskStatus,
  TaskView,
} from '@mowapp/shared';
import { Prisma } from '../generated/prisma/client.js';

export const isoDate = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export const toDate = (iso: string | null) => (iso ? new Date(iso) : null);
export const toNumber = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;

/** Coste por unidad con los decimales que se enseñan. */
const euros = (d: Prisma.Decimal | null) => d?.toDecimalPlaces(4).toNumber() ?? null;

/** Suma exacta: las cantidades llevan tres decimales. */
const sum = (rows: { delta: { toNumber(): number } }[]) =>
  +rows.reduce((total, m) => total + m.delta.toNumber(), 0).toFixed(3);

export const plotInclude = {
  plantings: {
    where: { status: 'active' },
    orderBy: [{ plantedAt: 'desc' }, { id: 'asc' }],
    take: 1,
    include: { crop: true },
  },
} satisfies Prisma.PlotInclude;
export const farmInclude = {
  plots: { where: { archivedAt: null }, select: { areaHa: true } },
} satisfies Prisma.FarmInclude;
export const countPlantings = { _count: { select: { plantings: true } } } as const;
export const plantingInclude = {
  plot: { select: { name: true } },
  crop: true,
  campaign: true,
} satisfies Prisma.PlantingInclude;
/** Movimientos que cuentan: ni anulados ni anulaciones. */
export const live = {
  reversesId: null,
  reversedBy: { is: null },
} satisfies Prisma.StockMovementWhereInput;
export const activityInclude = {
  createdBy: { select: { name: true } },
  plot: { select: { name: true, farmId: true } },
  planting: { select: { crop: { select: { name: true } }, campaign: { select: { closedAt: true } } } },
  movements: {
    where: live,
    include: { item: { select: { name: true, unit: true } }, lot: { select: { code: true } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.ActivityInclude;

export function plotView(p: Prisma.PlotGetPayload<{ include: typeof plotInclude }>): PlotView {
  const planting = p.plantings[0];
  const polygon = p.polygon as { coordinates?: Position[][] } | null;
  const lon = toNumber(p.centroidLon);
  const lat = toNumber(p.centroidLat);
  return {
    id: p.id,
    name: p.name,
    kind: p.kind,
    crop: planting?.crop.name ?? null,
    variety: planting?.variety ?? null,
    plantedAt: isoDate(planting?.plantedAt ?? null),
    areaHa: toNumber(p.areaHa),
    declaredAreaHa: toNumber(p.declaredAreaHa),
    location: p.locationName,
    farmId: p.farmId,
    irrigation: p.irrigation as Irrigation | null,
    soil: p.soil,
    reference: p.reference,
    design: p.design as LandDesign | null,
    cropDesign: (planting?.crop.design ?? null) as LandDesign | null,
    notes: p.notes,
    archived: p.archivedAt !== null,
    center: lon === null || lat === null ? null : [lon, lat],
    ring: polygon?.coordinates?.[0] ?? [],
  };
}

type Work = {
  kind: string;
  durationMinutes: number | null;
  people: number | null;
  hourCost: Prisma.Decimal | null;
};
type Moved = { delta: Prisma.Decimal; unitCost: Prisma.Decimal | null };

/** Valor de lo que sale del almacén, en céntimos. Lo que entra resta. */
export const spentCents = (rows: Moved[]) =>
  rows
    .reduce((total, m) => total.minus(m.delta.times(m.unitCost ?? 0)), new Prisma.Decimal(0))
    .times(100)
    .round()
    .toNumber();
/** Horas de todas las personas por su precio, en céntimos. */
export const labourCents = (a: Work) =>
  (a.hourCost ?? new Prisma.Decimal(0))
    .times((a.durationMinutes ?? 0) * (a.people ?? 1))
    .dividedBy(60)
    .times(100)
    .round()
    .toNumber();
/** Tiene horas de trabajo, pero no se sabe a qué precio. */
export const unpaidHours = (a: Work) => hoursArePaid(a.kind) && !!a.durationMinutes && !a.hourCost;
/** Lo gastado en una labor: lo que sale con signo negativo. */
export const usedIn = <T extends Moved>(rows: T[]) => rows.filter((m) => m.delta.lessThan(0));

/** Quién puede corregir una labor: gestión, todas; campo, las suyas. Con la campaña cerrada, nadie. */
export const activityView =
  (who: { userId: string; role: Role }) =>
  (a: Prisma.ActivityGetPayload<{ include: typeof activityInclude }>): ActivityView => ({
    id: a.id,
    kind: a.kind as ActivityKind,
    date: isoDate(a.performedAt) as string,
    plotId: a.plotId,
    plotName: a.plot.name,
    farmId: a.plot.farmId,
    plantingId: a.plantingId,
    crop: a.planting?.crop.name ?? null,
    minutes: a.durationMinutes,
    people: a.people,
    liters: toNumber(a.waterLiters),
    quantity: toNumber(a.quantity),
    unit: a.quantityUnit,
    quality: a.quality,
    destination: a.destination,
    notes: a.notes,
    author: a.createdBy?.name ?? null,
    inputs: usedIn(a.movements).map((m) => ({
      itemId: m.itemId,
      item: m.item.name,
      unit: m.item.unit,
      lotId: m.lotId,
      lot: m.lot?.code ?? null,
      quantity: -m.delta.toNumber(),
    })),
    cost: can(who.role, 'costs.manage')
      ? {
          hourCost: toNumber(a.hourCost),
          labourCents: labourCents(a),
          inputsCents: spentCents(usedIn(a.movements)),
        }
      : null,
    stored: sum(a.movements.filter((m) => m.delta.greaterThan(0))),
    editable:
      !a.planting?.campaign?.closedAt &&
      (can(who.role, 'activities.manage') ||
        (can(who.role, 'activities.register') && a.createdById === who.userId)),
  });

export const taskInclude = {
  plot: { select: { name: true, farmId: true } },
  assignee: { select: { name: true } },
  activity: { select: { id: true } },
} satisfies Prisma.TaskInclude;

export const taskView = (t: Prisma.TaskGetPayload<{ include: typeof taskInclude }>): TaskView => ({
  id: t.id,
  title: t.title,
  plotId: t.plotId,
  plotName: t.plot?.name ?? null,
  farmId: t.plot?.farmId ?? null,
  assigneeId: t.assigneeId,
  assignee: t.assignee?.name ?? null,
  dueAt: isoDate(t.dueAt),
  status: t.status as TaskStatus,
  priority: t.priority as Priority,
  kind: t.kind as ActivityKind | null,
  repeat: t.repeat as Repeat | null,
  notes: t.notes,
  activityId: t.activity?.id ?? null,
});

export const farmView = (f: Prisma.FarmGetPayload<{ include: typeof farmInclude }>): FarmView => ({
  id: f.id,
  name: f.name,
  location: f.location,
  design: f.design as FarmDesign | null,
  notes: f.notes,
  archived: f.archivedAt !== null,
  plots: f.plots.length,
  areaHa: +f.plots.reduce((s, p) => s + (toNumber(p.areaHa) ?? 0), 0).toFixed(4),
});

export const cropView = (c: Prisma.CropGetPayload<{ include: typeof countPlantings }>): CropView => ({
  id: c.id,
  name: c.name,
  permanent: c.permanent,
  design: c.design as LandDesign | null,
  varieties: c.varieties as string[],
  archived: c.archivedAt !== null,
  plantings: c._count.plantings,
});

export const campaignView = (
  c: Prisma.CampaignGetPayload<{ include: typeof countPlantings }>,
): CampaignView => ({
  id: c.id,
  name: c.name,
  startDate: isoDate(c.startDate),
  endDate: isoDate(c.endDate),
  closed: c.closedAt !== null,
  design: c.design as LandDesign | null,
  plantings: c._count.plantings,
});

export const plantingView = (
  p: Prisma.PlantingGetPayload<{ include: typeof plantingInclude }>,
): PlantingView => ({
  id: p.id,
  plotId: p.plotId,
  plotName: p.plot.name,
  cropId: p.cropId,
  crop: p.crop.name,
  permanent: p.crop.permanent,
  variety: p.variety,
  campaignId: p.campaignId,
  campaign: p.campaign?.name ?? null,
  locked: !!p.campaign?.closedAt,
  status: p.status as PlantingStatus,
  plantedAt: isoDate(p.plantedAt),
  finishedAt: isoDate(p.finishedAt),
  plantCount: p.plantCount,
  spacing: p.spacing,
  notes: p.notes,
});

export const itemInclude = {
  crop: { select: { name: true } },
  lots: {
    where: { quantity: { gt: 0 } },
    orderBy: [{ expiresAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
  },
  _count: { select: { movements: true, orderLines: true, purchaseLines: true } },
} satisfies Prisma.InventoryItemInclude;

export const itemView =
  (who: { role: Role }) =>
  (i: Prisma.InventoryItemGetPayload<{ include: typeof itemInclude }>): ItemView => ({
    id: i.id,
    name: i.name,
    category: i.category as ItemCategory,
    unit: i.unit,
    quantity: i.quantity.toNumber(),
    reserved: i.reserved.toNumber(),
    min: i.minQuantity.toNumber(),
    unitCost: can(who.role, 'stock.manage') ? euros(i.unitCost) : null,
    cropId: i.cropId,
    crop: i.crop?.name ?? null,
    design: i.design as GoodsDesign | null,
    trackLots: i.trackLots,
    notes: i.notes,
    archived: i.archivedAt !== null,
    used: i._count.movements + i._count.orderLines + i._count.purchaseLines > 0,
    lots: i.lots.map((l) => ({
      id: l.id,
      code: l.code,
      quantity: l.quantity.toNumber(),
      reserved: l.reserved.toNumber(),
      expiresAt: isoDate(l.expiresAt),
    })),
  });

export const movementInclude = {
  item: { select: { name: true, unit: true } },
  lot: { select: { code: true } },
  sourceActivity: { select: { plot: { select: { name: true } } } },
  order: { select: { customer: { select: { name: true } } } },
  purchase: { select: { supplier: { select: { name: true } } } },
  reversedBy: { select: { id: true } },
  createdBy: { select: { name: true } },
} satisfies Prisma.StockMovementInclude;

export const movementView =
  (who: { role: Role }) =>
  (m: Prisma.StockMovementGetPayload<{ include: typeof movementInclude }>): MovementView => {
    const delta = m.delta.toNumber();
    const reversal = m.reversesId !== null;
    const reversed = m.reversedBy !== null;
    return {
      id: m.id,
      date: isoDate(m.performedAt) as string,
      kind: m.kind as MovementKind,
      itemId: m.itemId,
      item: m.item.name,
      unit: m.item.unit,
      lotId: m.lotId,
      lot: m.lot?.code ?? null,
      delta,
      reason: m.reason,
      plotName: m.sourceActivity?.plot.name ?? null,
      customer: can(who.role, 'sales.view') ? (m.order?.customer.name ?? null) : null,
      orderId: can(who.role, 'sales.view') ? m.orderId : null,
      purchaseId: can(who.role, 'costs.manage') ? m.purchaseId : null,
      supplier: can(who.role, 'costs.manage') ? (m.purchase?.supplier.name ?? null) : null,
      unitCost: can(who.role, 'stock.manage') ? euros(m.unitCost) : null,
      author: m.createdBy?.name ?? null,
      reversal,
      reversed,
      // Los insumos se corrigen en su labor; las ventas y las compras, en su ficha.
      reversible:
        can(who.role, 'stock.manage') &&
        !reversal &&
        !reversed &&
        !m.orderId &&
        !m.purchaseId &&
        !(m.sourceActivityId && delta < 0),
    };
  };

export const lotInclude = {
  item: {
    select: { name: true, unit: true, category: true, design: true, crop: { select: { name: true } } },
  },
  movements: {
    where: { ...live, kind: 'entrada', orderId: null },
    include: {
      sourceActivity: {
        include: {
          plot: { select: { name: true } },
          planting: { select: { crop: { select: { name: true } } } },
        },
      },
    },
    orderBy: [{ performedAt: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.LotInclude;

export const lotView = (l: Prisma.LotGetPayload<{ include: typeof lotInclude }>): LotView => {
  const harvests = new Map(
    l.movements.flatMap((m) => (m.sourceActivity ? [[m.sourceActivity.id, m.sourceActivity] as const] : [])),
  );
  return {
    id: l.id,
    code: l.code,
    itemId: l.itemId,
    item: l.item.name,
    category: l.item.category as LotView['category'],
    crop: l.item.crop?.name ?? null,
    design: l.item.design as GoodsDesign | null,
    unit: l.item.unit,
    quantity: l.quantity.toNumber(),
    reserved: l.reserved.toNumber(),
    entered: sum(l.movements),
    expiresAt: isoDate(l.expiresAt),
    notes: l.notes,
    createdAt: isoDate(l.createdAt) as string,
    origins: [...harvests.values()].map((a) => ({
      activityId: a.id,
      plotId: a.plotId,
      plotName: a.plot.name,
      crop: a.planting?.crop.name ?? null,
      date: isoDate(a.performedAt) as string,
    })),
  };
};

export const orderInclude = {
  customer: { select: { name: true } },
} satisfies Prisma.SalesOrderInclude;

export const orderView = (o: Prisma.SalesOrderGetPayload<{ include: typeof orderInclude }>): OrderView => ({
  id: o.id,
  number: o.number,
  customerId: o.customerId,
  customer: o.customer.name,
  status: o.status as OrderStatus,
  date: isoDate(o.date) as string,
  dueAt: isoDate(o.dueAt),
  deliveredAt: isoDate(o.deliveredAt),
  totalCents: o.totalCents,
  returnedCents: o.returnedCents,
  paidCents: o.paidCents,
});

const author = { createdBy: { select: { name: true } } } as const;
const newest = [{ date: 'desc' as const }, { createdAt: 'desc' as const }];
export const orderDetailInclude = {
  customer: { select: { name: true, address: true, deliveryAddress: true } },
  ...author,
  lines: {
    include: {
      lot: { select: { code: true } },
      plot: { select: { name: true } },
      returns: { where: { return: { cancelledAt: null } } },
    },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  },
  payments: { include: author, orderBy: newest },
  returns: { include: { ...author, lines: true }, orderBy: newest },
} satisfies Prisma.SalesOrderInclude;

export const orderDetail = (
  o: Prisma.SalesOrderGetPayload<{ include: typeof orderDetailInclude }>,
): OrderDetail => ({
  ...orderView(o),
  notes: o.notes,
  author: o.createdBy?.name ?? null,
  deliveryAddress: o.customer.deliveryAddress ?? o.customer.address,
  lines: o.lines.map((l) => ({
    id: l.id,
    itemId: l.inventoryItemId,
    lotId: l.lotId,
    lot: l.lot?.code ?? null,
    plotId: l.plotId,
    plot: l.plot?.name ?? null,
    description: l.description,
    quantity: l.quantity.toNumber(),
    unit: l.unit,
    unitPrice: l.unitPrice.toNumber(),
    totalCents: l.totalCents,
    returned: sum(l.returns.map((r) => ({ delta: r.quantity }))),
  })),
  payments: o.payments.map((p) => ({
    id: p.id,
    amountCents: p.amountCents,
    method: p.method as PaymentMethod,
    date: isoDate(p.date) as string,
    notes: p.notes,
    author: p.createdBy?.name ?? null,
    cancelled: p.cancelledAt !== null,
  })),
  returns: o.returns.map((r) => ({
    id: r.id,
    date: isoDate(r.date) as string,
    reason: r.reason,
    author: r.createdBy?.name ?? null,
    amountCents: r.lines.reduce((total, l) => total + l.amountCents, 0),
    cancelled: r.cancelledAt !== null,
    lines: r.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity.toNumber(),
      unit: l.unit,
    })),
  })),
});

export const purchaseInclude = {
  supplier: { select: { name: true } },
} satisfies Prisma.PurchaseInclude;

export const purchaseView = (
  p: Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>,
): PurchaseView => ({
  id: p.id,
  supplierId: p.supplierId,
  supplier: p.supplier.name,
  status: p.status as PurchaseStatus,
  date: isoDate(p.date) as string,
  receivedAt: isoDate(p.receivedAt),
  reference: p.reference,
  totalCents: p.totalCents,
});

export const purchaseDetailInclude = {
  ...purchaseInclude,
  ...author,
  lines: {
    include: { item: { select: { trackLots: true } }, movement: { select: { lotId: true } } },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.PurchaseInclude;

export const purchaseDetail = (
  p: Prisma.PurchaseGetPayload<{ include: typeof purchaseDetailInclude }>,
): PurchaseDetail => ({
  ...purchaseView(p),
  notes: p.notes,
  author: p.createdBy?.name ?? null,
  lines: p.lines.map((l) => ({
    id: l.id,
    itemId: l.inventoryItemId,
    description: l.description,
    quantity: l.quantity.toNumber(),
    unit: l.unit,
    unitPrice: l.unitPrice.toNumber(),
    totalCents: l.totalCents,
    trackLots: l.item?.trackLots ?? false,
    lotCode: l.lotCode,
    expiresAt: isoDate(l.expiresAt),
    lotId: l.movement?.lotId ?? null,
  })),
});

export const expenseInclude = {
  ...author,
  supplier: { select: { name: true } },
  plot: { select: { name: true } },
  planting: { select: { crop: { select: { name: true } }, campaign: { select: { closedAt: true } } } },
} satisfies Prisma.ExpenseInclude;

export const expenseView = (
  e: Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>,
): ExpenseView => ({
  id: e.id,
  category: e.category as ExpenseCategory,
  concept: e.concept,
  date: isoDate(e.date) as string,
  amountCents: e.amountCents,
  supplierId: e.supplierId,
  supplier: e.supplier?.name ?? null,
  plotId: e.plotId,
  plotName: e.plot?.name ?? null,
  plantingId: e.plantingId,
  crop: e.planting?.crop.name ?? null,
  notes: e.notes,
  author: e.createdBy?.name ?? null,
  locked: !!e.planting?.campaign?.closedAt,
});
