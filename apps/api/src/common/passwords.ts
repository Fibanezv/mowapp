import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

/** Mismos parámetros que el piloto: sus contraseñas siguen siendo válidas. */
const OPTIONS = { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 4 } as const;

export const hashPassword = (password: string) => argon2.hash(password, OPTIONS);

/** Si la persona no existe se comprueba igualmente contra esta, para tardar lo mismo. */
const decoy = hashPassword(randomBytes(24).toString('hex'));

export async function checkPassword(hash: string | null | undefined, password: string): Promise<boolean> {
  const ok = await argon2.verify(hash ?? (await decoy), password).catch(() => false);
  return ok && !!hash;
}

export const temporaryPassword = () => randomBytes(15).toString('base64url');
