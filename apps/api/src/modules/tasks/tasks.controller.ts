import { Body, Controller, Inject, NotFoundException, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { type TaskPatch, taskPatch, type TaskView } from '@mowapp/shared';
import { Allow, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { taskView } from '../../common/mappers.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Controller('tasks')
export class TasksController {
  constructor(@Inject(Audit) private readonly audit: Audit) {}

  @Allow('tasks.complete')
  @Patch(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(taskPatch)) data: TaskPatch,
  ): Promise<TaskView> {
    const task = await this.audit.run(who, 'task.status', id, async (tx) => {
      const { count } = await tx.task.updateMany({ where: { id, organizationId: who.organizationId }, data });
      if (!count) throw new NotFoundException();
      return tx.task.findUniqueOrThrow({ where: { id } });
    });
    return taskView(task);
  }
}
