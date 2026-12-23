import { can } from '@mowapp/shared';
import type {
  ActivityKind,
  ActivityView,
  CampaignView,
  CropView,
  FarmView,
  Irrigation,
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
export const activityInclude = {
  createdBy: { select: { name: true } },
  plot: { select: { name: true } },
  planting: { select: { crop: { select: { name: true } }, campaign: { select: { closedAt: true } } } },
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
