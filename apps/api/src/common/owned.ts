import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PlaceQuery } from '@mowapp/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { fieldError } from './errors.js';

type Tx = Prisma.TransactionClient;

export function mustExist<T>(row: T | null): T {
  if (!row) throw new NotFoundException();
  return row;
}

/** Filtro de lo que cuelga de una parcela, por parcela, por finca o por cultivo. */
export const inPlace = ({ farmId, plotId, cropId }: PlaceQuery) => ({
  ...(plotId && { plotId }),
  ...(farmId && { plot: { is: { farmId: farmId === 'none' ? null : farmId } } }),
  ...(cropId && { planting: { is: { cropId } } }),
});

/** Lo que tiene historial no se borra. */
export const inUse = (message: string) => new ConflictException({ code: 'en_uso', message });

/**
 * Comprueba que lo elegido en un formulario es de la misma empresa y sigue en uso.
 * `current` es lo que ya tenía la ficha: se puede conservar aunque se haya archivado.
 */
export async function pickFarm(tx: Tx, organizationId: string, id: string | null, current?: string | null) {
  if (!id) return;
  const row = await tx.farm.findFirst({ where: { id, organizationId } });
  if (!row || (row.archivedAt && id !== current)) throw fieldError('farmId', 'Elige una finca de la lista');
}
export async function pickPlot(tx: Tx, organizationId: string, id: string | null, current?: string | null) {
  if (!id) return;
  const row = await tx.plot.findFirst({ where: { id, organizationId } });
  if (!row || (row.archivedAt && id !== current)) throw fieldError('plotId', 'Elige una parcela de la lista');
}
/** Cultivo de esa parcela. Deja bloqueada su campaña, que tiene que estar abierta. */
export async function pickPlanting(tx: Tx, organizationId: string, plotId: string, id: string) {
  const row = await tx.planting.findFirst({ where: { id, plotId, organizationId } });
  if (!row) throw fieldError('plantingId', 'Elige un cultivo de esta parcela');
  await openCampaign(tx, organizationId, row.campaignId);
}
export async function pickCrop(tx: Tx, organizationId: string, id: string, current?: string | null) {
  const row = await tx.crop.findFirst({ where: { id, organizationId } });
  if (!row || (row.archivedAt && id !== current)) throw fieldError('cropId', 'Elige un cultivo de la lista');
  return row;
}

export async function pickPerson(tx: Tx, organizationId: string, id: string | null, current?: string | null) {
  if (!id || id === current) return;
  if (!(await tx.membership.count({ where: { userId: id, organizationId, active: true } })))
    throw fieldError('assigneeId', 'Elige a alguien del equipo');
}

/** Bloquea la campaña mientras dura el cambio, para que nadie la cierre a la vez. */
export async function openCampaign(tx: Tx, organizationId: string, id: string | null) {
  if (!id) return;
  await tx.$queryRaw`SELECT id FROM campaigns WHERE id = ${id} FOR UPDATE`;
  const row = await tx.campaign.findFirst({ where: { id, organizationId } });
  if (!row) throw fieldError('campaignId', 'Elige una campaña de la lista');
  if (row.closedAt)
    throw new ConflictException({
      code: 'campana_cerrada',
      message: `«${row.name}» está cerrada y no admite cambios`,
    });
}
