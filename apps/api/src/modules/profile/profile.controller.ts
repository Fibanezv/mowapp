import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  UnprocessableEntityException,
} from '@nestjs/common';
import { type DeviceView, type ProfileInput, profileInput, type SessionView } from '@mowapp/shared';
import { Anyone, type Identity, Who } from '../../common/access.js';
import { Attempts } from '../../common/attempts.js';
import { Audit } from '../../common/audit.js';
import { emailTaken } from '../../common/errors.js';
import { checkPassword } from '../../common/passwords.js';
import { PrismaService } from '../../common/prisma.service.js';
import { sessionView } from '../../common/sessions.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Anyone()
@Controller('profile')
export class ProfileController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
    @Inject(Attempts) private readonly attempts: Attempts,
  ) {}

  @Patch()
  async update(
    @Who() who: Identity,
    @Body(new ZodPipe(profileInput)) { name, email, password }: ProfileInput,
  ): Promise<SessionView> {
    const { user } = who.session;
    if (email !== user.email) {
      const attempt = `password:${who.userId}`;
      await this.attempts.take(attempt, 5);
      if (!(await checkPassword(user.passwordHash, password))) {
        const message = 'Para cambiar el correo, escribe tu contraseña actual';
        throw new UnprocessableEntityException({
          code: 'datos_invalidos',
          message,
          fields: { password: message },
        });
      }
      await this.attempts.clear(attempt);
    }
    const updated = await this.audit
      .run(who, 'user.profile', who.userId, (tx) =>
        tx.user.update({ where: { id: who.userId }, data: { name, email } }),
      )
      .catch(emailTaken);
    return sessionView({ ...who.session, user: updated }, who.role);
  }

  @Get('sessions')
  async sessions(@Who() who: Identity): Promise<DeviceView[]> {
    const rows = await this.db.loginSession.findMany({
      where: { userId: who.userId, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: 'desc' },
    });
    return rows.map((s) => ({
      id: s.publicId,
      device: s.device || 'Navegador',
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      current: s.tokenHash === who.session.tokenHash,
    }));
  }

  /** Cierra todas menos la que se está usando. */
  @Delete('sessions')
  @HttpCode(204)
  async closeOthers(@Who() who: Identity) {
    await this.audit.run(who, 'session.close_others', null, (tx) =>
      tx.loginSession.deleteMany({
        where: { userId: who.userId, tokenHash: { not: who.session.tokenHash } },
      }),
    );
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async close(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string) {
    await this.audit.run(who, 'session.close', null, async (tx) => {
      const { count } = await tx.loginSession.deleteMany({ where: { publicId: id, userId: who.userId } });
      if (!count) throw new NotFoundException();
    });
  }
}
