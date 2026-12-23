import { can } from '@mowapp/shared';
import type {
  ActivityKind,
  ActivityView,
  CampaignView,
  CropView,
  FarmView,
  Irrigation,
  ItemCategory,
  ItemView,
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
  Repeat,
  Role,
  TaskStatus,
  TaskView,
} from '@mowapp/shared';
import type { Prisma } from '../generated/prisma/client.js';

export const isoDate = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export const toDate = (iso: string | null) => (iso ? new Date(iso) : null);
export const toNumber = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;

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
  plot: { select: { name: true } },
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
    notes: p.notes,
    archived: p.archivedAt !== null,
    center: lon === null || lat === null ? null : [lon, lat],
    ring: polygon?.coordinates?.[0] ?? [],
  };
}

/** Quién puede corregir una labor: gestión, todas; campo, las suyas. Con la campaña cerrada, nadie. */
export const activityView =
  (who: { userId: string; role: Role }) =>
  (a: Prisma.ActivityGetPayload<{ include: typeof activityInclude }>): ActivityView => ({
    id: a.id,
    kind: a.kind as ActivityKind,
    date: isoDate(a.performedAt) as string,
    plotId: a.plotId,
    plotName: a.plot.name,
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
    inputs: a.movements
      .filter((m) => m.delta.lessThan(0))
      .map((m) => ({
        itemId: m.itemId,
        item: m.item.name,
        unit: m.item.unit,
        lotId: m.lotId,
        lot: m.lot?.code ?? null,
        quantity: -m.delta.toNumber(),
      })),
    stored: sum(a.movements.filter((m) => m.delta.greaterThan(0))),
    editable:
      !a.planting?.campaign?.closedAt &&
      (can(who.role, 'activities.manage') ||
        (can(who.role, 'activities.register') && a.createdById === who.userId)),
  });

export const taskInclude = {
  plot: { select: { name: true } },
  assignee: { select: { name: true } },
  activity: { select: { id: true } },
} satisfies Prisma.TaskInclude;

export const taskView = (t: Prisma.TaskGetPayload<{ include: typeof taskInclude }>): TaskView => ({
  id: t.id,
  title: t.title,
  plotId: t.plotId,
  plotName: t.plot?.name ?? null,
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
  notes: f.notes,
  archived: f.archivedAt !== null,
  plots: f.plots.length,
  areaHa: +f.plots.reduce((s, p) => s + (toNumber(p.areaHa) ?? 0), 0).toFixed(4),
});

export const cropView = (c: Prisma.CropGetPayload<{ include: typeof countPlantings }>): CropView => ({
  id: c.id,
  name: c.name,
  permanent: c.permanent,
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
  _count: { select: { movements: true, orderLines: true } },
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
    unitCost: can(who.role, 'stock.manage') ? toNumber(i.unitCost) : null,
    cropId: i.cropId,
    crop: i.crop?.name ?? null,
    trackLots: i.trackLots,
    notes: i.notes,
    archived: i.archivedAt !== null,
    used: i._count.movements + i._count.orderLines > 0,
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
      author: m.createdBy?.name ?? null,
      reversal,
      reversed,
      // Los insumos se corrigen en su labor y las ventas en su pedido.
      reversible:
        can(who.role, 'stock.manage') &&
        !reversal &&
        !reversed &&
        !m.orderId &&
        !(m.sourceActivityId && delta < 0),
    };
  };

export const lotInclude = {
  item: { select: { name: true, unit: true } },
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
    include: { lot: { select: { code: true } }, returns: { where: { return: { cancelledAt: null } } } },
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
