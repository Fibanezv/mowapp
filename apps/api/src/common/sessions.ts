import { createHash, randomBytes } from 'node:crypto';
import type { SessionView } from '@mowapp/shared';
import type { Request, Response } from 'express';
import { isProduction } from '../env.js';
import type { Prisma } from '../generated/prisma/client.js';

export const COOKIE = 'mowapp_session';
const DAYS = 14;

export const fingerprint = (value: string) => createHash('sha256').update(value).digest('hex');

export const sessionInclude = { user: true, organization: true } satisfies Prisma.LoginSessionInclude;
export type SessionRow = Prisma.LoginSessionGetPayload<{ include: typeof sessionInclude }>;

const cookieOptions = () =>
  ({ httpOnly: true, sameSite: 'lax', secure: isProduction(), path: '/api' }) as const;

export function readCookie(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === COOKIE && value) return value;
  }
  return null;
}

/** Nombre corto del dispositivo, para reconocer la sesión en la lista. */
export function deviceName(agent = ''): string {
  const browser = [
    ['Edg/', 'Edge'],
    ['OPR/', 'Opera'],
    ['Firefox/', 'Firefox'],
    ['Chrome/', 'Chrome'],
    ['Safari/', 'Safari'],
  ].find(([key]) => agent.includes(key!))?.[1];
  const system = [
    ['iPhone', 'iPhone'],
    ['iPad', 'iPad'],
    ['Android', 'Android'],
    ['Windows', 'Windows'],
    ['Mac OS', 'Mac'],
    ['Linux', 'Linux'],
  ].find(([key]) => agent.includes(key!))?.[1];
  return [browser ?? 'Navegador', system].filter(Boolean).join(' en ');
}

/** Guarda solo la huella: quien lea la base de datos no puede usar la sesión. */
export async function openSession(
  tx: Prisma.TransactionClient,
  req: Request,
  res: Response,
  who: { userId: string; organizationId: string },
): Promise<SessionRow> {
  const token = randomBytes(48).toString('base64url');
  await tx.loginSession.deleteMany({ where: { userId: who.userId, expiresAt: { lt: new Date() } } });
  const row = await tx.loginSession.create({
    data: {
      userId: who.userId,
      organizationId: who.organizationId,
      tokenHash: fingerprint(token),
      csrfToken: randomBytes(32).toString('base64url'),
      device: deviceName(req.headers['user-agent']),
      expiresAt: new Date(Date.now() + DAYS * 86_400_000),
    },
    include: sessionInclude,
  });
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: DAYS * 86_400_000 });
  return row;
}

export const clearCookie = (res: Response) => res.clearCookie(COOKIE, cookieOptions());

export const sessionView = (row: SessionRow, role: SessionView['role']): SessionView => ({
  user: { id: row.user.id, name: row.user.name, email: row.user.email },
  role,
  organization: {
    id: row.organization.id,
    name: row.organization.name,
    areaUnit: row.organization.areaUnit as SessionView['organization']['areaUnit'],
  },
  csrfToken: row.csrfToken,
  mustChangePassword: row.user.forcePasswordChange,
});
