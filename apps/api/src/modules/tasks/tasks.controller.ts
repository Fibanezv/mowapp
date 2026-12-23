import {
  Body,
  Controller,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { type TaskPatch, taskPatch, type TaskView } from '@mowapp/shared';
import { taskView } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { DemoTenantGuard, OrgId } from '../../common/tenant.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Controller('tasks')
@UseGuards(DemoTenantGuard)
export class TasksController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Patch(':id')
  async update(
    @OrgId() organizationId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(taskPatch)) data: TaskPatch,
  ): Promise<TaskView> {
    return this.db.$transaction(async (tx) => {
      const { count } = await tx.task.updateMany({ where: { id, organizationId }, data });
      if (!count) throw new NotFoundException();
      await tx.auditEvent.create({ data: { organizationId, action: 'task.status', resourceId: id } });
      return taskView(await tx.task.findUniqueOrThrow({ where: { id } }));
    });
  }
}
