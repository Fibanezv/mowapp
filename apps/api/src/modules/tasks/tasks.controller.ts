import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type Page,
  type TaskDate,
  taskDate,
  type TaskInput,
  taskInput,
  type TaskPatch,
  taskPatch,
  type TaskQuery,
  taskQuery,
  type TaskView,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import { taskInclude, taskView, toDate } from '../../common/mappers.js';
import { inPlace, inUse, pickPerson, pickPlot } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { lockTask, setStatus } from './progress.js';

@Controller('tasks')
export class TasksController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(@Who() who: Identity, @Query(new ZodPipe(taskQuery)) query: TaskQuery): Promise<Page<TaskView>> {
    const { page, pageSize, q, state, from, to, mine } = query;
    const where: Prisma.TaskWhereInput = {
      organizationId: who.organizationId,
      ...(state !== 'all' && { status: state === 'done' ? 'done' : { not: 'done' } }),
      ...((from || to) && {
        dueAt: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
      }),
      ...(query.assigneeId && { assigneeId: query.assigneeId }),
      ...(mine === 'true' && { assigneeId: who.userId }),
      ...inPlace(query),
      ...(q && {
        OR: [{ title: { contains: q } }, { notes: { contains: q } }, { plot: { name: { contains: q } } }],
      }),
    };
    const [rows, total] = await this.db.$transaction([
      this.db.task.findMany({
        where,
        include: taskInclude,
        orderBy:
          state === 'done'
            ? [{ completedAt: 'desc' }, { id: 'asc' }]
            : [{ dueAt: { sort: 'asc', nulls: 'last' } }, { title: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.task.count({ where }),
    ]);
    return { items: rows.map(taskView), total, page, pageSize };
  }

  @Allow('tasks.manage')
  @Post()
  create(@Who() who: Identity, @Body(new ZodPipe(taskInput)) data: TaskInput): Promise<TaskView> {
    const { organizationId } = who;
    return this.audit
      .run(who, 'task.create', null, async (tx) => {
        await pickPlot(tx, organizationId, data.plotId);
        await pickPerson(tx, organizationId, data.assigneeId);
        return tx.task.create({
          data: { ...data, dueAt: toDate(data.dueAt), organizationId },
          include: taskInclude,
        });
      })
      .then(taskView);
  }

  @Allow('tasks.manage')
  @Put(':id')
  update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(taskInput)) data: TaskInput,
  ): Promise<TaskView> {
    return this.change(who, id, 'task.update', async (tx) => {
      const before = await lockTask(tx, who.organizationId, id);
      await pickPlot(tx, who.organizationId, data.plotId, before.plotId);
      await pickPerson(tx, who.organizationId, data.assigneeId, before.assigneeId);
      await tx.task.update({ where: { id }, data: { ...data, dueAt: toDate(data.dueAt) } });
    });
  }

  @Allow('tasks.manage')
  @Patch(':id/date')
  move(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(taskDate)) { dueAt }: TaskDate,
  ): Promise<TaskView> {
    return this.change(who, id, 'task.move', async (tx) => {
      const before = await lockTask(tx, who.organizationId, id);
      if (before.repeat && !dueAt) throw fieldError('dueAt', 'Para repetirla hace falta una fecha');
      await tx.task.update({ where: { id }, data: { dueAt: toDate(dueAt) } });
    });
  }

  @Allow('tasks.complete')
  @Patch(':id')
  status(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(taskPatch)) { status }: TaskPatch,
  ): Promise<TaskView> {
    return this.change(who, id, 'task.status', (tx) => setStatus(tx, who.organizationId, id, status));
  }

  @Allow('tasks.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'task.delete', id, async (tx) => {
      await lockTask(tx, who.organizationId, id);
      if (await tx.activity.count({ where: { taskId: id } }))
        throw inUse('Esta tarea tiene una labor registrada y se conserva en el historial');
      await tx.task.delete({ where: { id } });
    });
  }

  private async change(
    who: Identity,
    id: string,
    action: string,
    run: (tx: Prisma.TransactionClient) => Promise<void>,
  ) {
    const row = await this.audit.run(who, action, id, async (tx) => {
      await run(tx);
      return tx.task.findUniqueOrThrow({ where: { id }, include: taskInclude });
    });
    return taskView(row);
  }
}
