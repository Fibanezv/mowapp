import { nextDate, type Repeat, type TaskStatus } from '@mowapp/shared';
import { isoDate, toDate } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import type { Prisma } from '../../generated/prisma/client.js';

/** Bloquea la tarea mientras dura el cambio: terminarla dos veces a la vez cuenta como una. */
export async function lockTask(tx: Prisma.TransactionClient, organizationId: string, id: string) {
  await tx.$queryRaw`SELECT id FROM tasks WHERE id = ${id} FOR UPDATE`;
  return mustExist(await tx.task.findFirst({ where: { id, organizationId } }));
}

/**
 * Cambia el estado. Al terminar una tarea que se repite se crea la siguiente;
 * al reabrirla se retira, si nadie la ha empezado.
 */
export async function setStatus(
  tx: Prisma.TransactionClient,
  organizationId: string,
  id: string,
  status: TaskStatus,
) {
  const task = await lockTask(tx, organizationId, id);
  const done = status === 'done';
  if (done && task.status !== 'done' && task.repeat && task.dueAt) {
    const { title, plotId, priority, assigneeId, kind, notes, repeat } = task;
    if (!(await tx.task.count({ where: { previousId: id } })))
      await tx.task.create({
        data: {
          organizationId,
          title,
          plotId,
          priority,
          assigneeId,
          kind,
          notes,
          repeat,
          previousId: id,
          dueAt: toDate(nextDate(isoDate(task.dueAt)!, repeat as Repeat)),
        },
      });
  }
  if (!done && task.status === 'done')
    await tx.task.deleteMany({ where: { previousId: id, organizationId, status: 'pending' } });
  await tx.task.update({
    where: { id },
    data: { status, completedAt: done ? (task.completedAt ?? new Date()) : null },
  });
}
