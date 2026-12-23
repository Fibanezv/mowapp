import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type LoginInput,
  loginInput,
  type PasswordInput,
  passwordInput,
  type Role,
  type SessionView,
} from '@mowapp/shared';
import type { Request, Response } from 'express';
import { Anyone, type Identity, Public, Who } from '../../common/access.js';
import { Attempts } from '../../common/attempts.js';
import { Audit } from '../../common/audit.js';
import { checkPassword, hashPassword } from '../../common/passwords.js';
import { PrismaService } from '../../common/prisma.service.js';
import { clearCookie, openSession, sessionView } from '../../common/sessions.js';
import { ZodPipe } from '../../common/zod.pipe.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
    @Inject(Attempts) private readonly attempts: Attempts,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginInput)) data: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    const byEmail = `email:${data.email}`;
    const byAddress = `ip:${req.ip}`;
    await this.attempts.take(byAddress, 20);
    await this.attempts.take(byEmail, 5);
    const user = await this.db.user.findUnique({
      where: { email: data.email },
      include: { memberships: { where: { active: true }, orderBy: { createdAt: 'asc' }, take: 1 } },
    });
    if (!(await checkPassword(user?.passwordHash, data.password)) || !user)
      throw new UnauthorizedException({
        code: 'credenciales',
        message: 'El correo o la contraseña no son correctos',
      });
    const member = user.memberships[0];
    if (!member) throw new ForbiddenException('Tu acceso está desactivado. Habla con quien lleva la cuenta.');
    await this.attempts.clear(byEmail);
    await this.attempts.giveBack(byAddress);
    const { organizationId } = member;
    return this.db.$transaction(async (tx) => {
      const session = await openSession(tx, req, res, { userId: user.id, organizationId });
      await tx.auditEvent.create({ data: { organizationId, userId: user.id, action: 'session.login' } });
      return sessionView(session, member.role as Role);
    });
  }

  @Anyone({ whilePending: true })
  @Get('session')
  session(@Who() who: Identity): SessionView {
    return sessionView(who.session, who.role);
  }

  @Anyone({ whilePending: true })
  @Post('logout')
  @HttpCode(204)
  async logout(@Who() who: Identity, @Res({ passthrough: true }) res: Response) {
    await this.audit.run(who, 'session.logout', null, (tx) =>
      tx.loginSession.deleteMany({ where: { tokenHash: who.session.tokenHash } }),
    );
    clearCookie(res);
  }

  /** Cierra todas las sesiones y abre una nueva en este dispositivo. */
  @Anyone({ whilePending: true })
  @Post('password')
  @HttpCode(200)
  async password(
    @Who() who: Identity,
    @Body(new ZodPipe(passwordInput)) data: PasswordInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionView> {
    // También se limita aquí: una sesión abierta no debe servir para adivinar la contraseña.
    const attempt = `password:${who.userId}`;
    await this.attempts.take(attempt, 5);
    if (!(await checkPassword(who.session.user.passwordHash, data.current))) {
      throw invalid('current', 'La contraseña actual no es correcta');
    }
    await this.attempts.clear(attempt);
    if (data.next === data.current) throw invalid('next', 'Elige una contraseña distinta de la actual');
    const passwordHash = await hashPassword(data.next);
    const session = await this.audit.run(who, 'user.password', who.userId, async (tx) => {
      await tx.user.update({ where: { id: who.userId }, data: { passwordHash, forcePasswordChange: false } });
      await tx.loginSession.deleteMany({ where: { userId: who.userId } });
      return openSession(tx, req, res, who);
    });
    return sessionView(session, who.role);
  }
}

const invalid = (field: string, message: string) =>
  new UnprocessableEntityException({ code: 'datos_invalidos', message, fields: { [field]: message } });
