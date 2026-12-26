import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  type MemberInput,
  memberInput,
  type MemberPatch,
  memberPatch,
  type MemberView,
  type RangeQuery,
  rangeQuery,
  type Role,
  type TeamFigure,
  type TemporaryPassword,
} from '@mowapp/shared';
import { Allow, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { isoDate } from '../../common/mappers.js';
import { emailTaken } from '../../common/errors.js';
import { hashPassword, temporaryPassword } from '../../common/passwords.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';

type Member = Prisma.MembershipGetPayload<{ include: { user: true } }>;

const view = (m: Member, who: Identity): MemberView => ({
  id: m.id,
  userId: m.userId,
  name: m.user.name,
  email: m.user.email,
  role: m.role as Role,
  active: m.active,
  pending: m.user.forcePasswordChange,
  self: m.userId === who.userId,
});

@Allow('team.manage')
@Controller('team')
export class TeamController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Get()
  async list(@Who() who: Identity): Promise<MemberView[]> {
    const rows = await this.db.membership.findMany({
      where: { organizationId: who.organizationId },
      include: { user: true },
      orderBy: [{ active: 'desc' }, { user: { name: 'asc' } }],
    });
    return rows.map((m) => view(m, who));
  }

  /** Labores anotadas y tareas hechas por mes y persona. */
  @Get('figures')
  async figures(
    @Who() { organizationId }: Identity,
    @Query(new ZodPipe(rangeQuery)) { from, to }: RangeQuery,
  ): Promise<TeamFigure[]> {
    const end = new Date(Date.parse(to) + 86_400_000);
    const [activities, tasks] = await Promise.all([
      this.db.activity.findMany({
        where: {
          organizationId,
          createdById: { not: null },
          performedAt: { gte: new Date(from), lte: new Date(to) },
        },
        select: { createdById: true, performedAt: true, durationMinutes: true, people: true },
      }),
      this.db.task.findMany({
        where: {
          organizationId,
          status: 'done',
          assigneeId: { not: null },
          completedAt: { gte: new Date(from), lt: end },
        },
        select: { assigneeId: true, completedAt: true },
      }),
    ]);
    const sums = new Map<string, TeamFigure>();
    const sum = (userId: string, date: Date) => {
      const month = isoDate(date)!.slice(0, 7);
      const key = `${month} ${userId}`;
      const row = sums.get(key) ?? { month, userId, activities: 0, minutes: 0, tasks: 0 };
      sums.set(key, row);
      return row;
    };
    for (const a of activities) {
      const row = sum(a.createdById!, a.performedAt);
      row.activities++;
      row.minutes += (a.durationMinutes ?? 0) * (a.people ?? 1);
    }
    for (const t of tasks) sum(t.assigneeId!, t.completedAt!).tasks++;
    return [...sums.values()];
  }

  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(memberInput)) { name, email, role }: MemberInput,
  ): Promise<TemporaryPassword> {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const member = await this.audit
      .run(who, 'member.create', null, (tx) =>
        tx.membership.create({
          data: {
            role,
            organization: { connect: { id: who.organizationId } },
            user: { create: { name, email, passwordHash, forcePasswordChange: true } },
          },
          include: { user: true },
        }),
      )
      .catch(emailTaken);
    return { member: view(member, who), temporaryPassword: password };
  }

  @Patch(':id')
  changeRole(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(memberPatch)) { role }: MemberPatch,
  ): Promise<MemberView> {
    return this.change(who, id, 'member.role', { role });
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<MemberView> {
    return this.change(who, id, 'member.deactivate', { active: false });
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<MemberView> {
    return this.change(who, id, 'member.reactivate', { active: true });
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  async resetPassword(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TemporaryPassword> {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const member = await this.audit.run(who, 'member.reset_password', id, async (tx) => {
      const { userId } = await this.target(tx, who, id);
      // La cuenta podría usarse también en otra empresa: desde aquí no se toca.
      if (await tx.membership.count({ where: { userId, organizationId: { not: who.organizationId } } }))
        throw new ConflictException(
          'Esta persona también está en otra empresa y debe cambiar ella su contraseña',
        );
      await tx.user.update({ where: { id: userId }, data: { passwordHash, forcePasswordChange: true } });
      await tx.loginSession.deleteMany({ where: { userId } });
      return tx.membership.findUniqueOrThrow({ where: { id }, include: { user: true } });
    });
    return { member: view(member, who), temporaryPassword: password };
  }

  private async change(who: Identity, id: string, action: string, data: { role?: Role; active?: boolean }) {
    const member = await this.audit.run(who, action, id, async (tx) => {
      const { userId } = await this.target(tx, who, id);
      if (data.active === false)
        await tx.loginSession.deleteMany({ where: { userId, organizationId: who.organizationId } });
      return tx.membership.update({ where: { id }, data, include: { user: true } });
    });
    return view(member, who);
  }

  /**
   * Nadie se cambia a sí mismo, y los cambios de equipo van de uno en uno por empresa.
   * Así, dos propietarios que se den de baja a la vez no la dejan sin ninguno.
   */
  private async target(tx: Prisma.TransactionClient, who: Identity, id: string) {
    const { organizationId } = who;
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId} FOR UPDATE`;
    const [me] = await tx.$queryRaw<{ role: string; active: number | boolean }[]>`
      SELECT role, active FROM memberships
      WHERE organization_id = ${organizationId} AND user_id = ${who.userId} FOR UPDATE`;
    if (!me?.active || me.role !== 'owner') throw new ForbiddenException('No tienes permiso para hacer esto');
    const member = await tx.membership.findFirst({ where: { id, organizationId } });
    if (!member) throw new NotFoundException();
    if (member.userId === who.userId)
      throw new ConflictException('No puedes cambiar tu propio acceso. Pídeselo a otro propietario.');
    return member;
  }
}
