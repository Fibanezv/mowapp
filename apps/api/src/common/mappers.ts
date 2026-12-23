import type {
  ActivityKind,
  ActivityView,
  PlotView,
  Position,
  Priority,
  TaskStatus,
  TaskView,
} from '@mowapp/shared';
import type { Prisma } from '../generated/prisma/client.js';

export const isoDate = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export const toNumber = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;

export const plotInclude = {
  plantings: { where: { status: 'active' }, orderBy: { plantedAt: 'desc' }, take: 1 },
} satisfies Prisma.PlotInclude;
export const activityInclude = {
  plot: { select: { name: true } },
  planting: { select: { cropName: true } },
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
    crop: planting?.cropName ?? null,
    variety: planting?.variety ?? null,
    plantedAt: isoDate(planting?.plantedAt ?? null),
    areaHa: toNumber(p.areaHa),
    location: p.locationName,
    center: lon === null || lat === null ? null : [lon, lat],
    ring: polygon?.coordinates?.[0] ?? [],
  };
}

export const activityView = (
  a: Prisma.ActivityGetPayload<{ include: typeof activityInclude }>,
): ActivityView => ({
  id: a.id,
  kind: a.kind as ActivityKind,
  date: isoDate(a.performedAt) as string,
  plotId: a.plotId,
  plotName: a.plot.name,
  crop: a.planting?.cropName ?? null,
  minutes: a.durationMinutes,
  liters: toNumber(a.waterLiters),
  quantity: toNumber(a.quantity),
  unit: a.quantityUnit,
  notes: a.notes,
});

export const taskView = (t: Prisma.TaskGetPayload<object>): TaskView => ({
  id: t.id,
  title: t.title,
  plotId: t.plotId,
  dueAt: isoDate(t.dueAt),
  status: t.status as TaskStatus,
  priority: t.priority as Priority,
});
