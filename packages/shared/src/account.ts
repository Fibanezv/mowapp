import { z } from 'zod';
import { AREA_UNITS, type AreaUnit, type Role, ROLES } from './catalog.js';

const name = z.string().trim().min(2, 'Escribe al menos 2 letras').max(120, 'Es demasiado largo');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Es demasiado largo')
  .pipe(z.email('Escribe un correo válido'));
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'Es demasiado largo')
    .transform((v) => v || null);

export const loginInput = z.object({
  email,
  password: z.string().min(1, 'Escribe tu contraseña').max(128, 'Es demasiado larga'),
});
export type LoginInput = z.infer<typeof loginInput>;

export const passwordInput = z.object({
  current: z.string().min(1, 'Escribe tu contraseña actual').max(128, 'Es demasiado larga'),
  next: z.string().min(12, 'Usa al menos 12 caracteres').max(128, 'Usa como mucho 128 caracteres'),
});
export type PasswordInput = z.infer<typeof passwordInput>;

/** Cambiar el correo exige la contraseña, porque es con lo que se entra. */
export const profileInput = z.object({ name, email, password: z.string().max(128).default('') });
export type ProfileInput = z.infer<typeof profileInput>;

export const organizationInput = z.object({
  name,
  taxId: optional(20),
  address: optional(200),
  phone: optional(40),
  areaUnit: z.enum(AREA_UNITS),
});
export type OrganizationInput = z.infer<typeof organizationInput>;

export const memberInput = z.object({ name, email, role: z.enum(ROLES) });
export type MemberInput = z.infer<typeof memberInput>;
export const memberPatch = z.object({ role: z.enum(ROLES) });
export type MemberPatch = z.infer<typeof memberPatch>;

export interface SessionView {
  user: { id: string; name: string; email: string };
  role: Role;
  organization: { id: string; name: string; areaUnit: AreaUnit };
  csrfToken: string;
  mustChangePassword: boolean;
}

export interface DeviceView {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface OrganizationView {
  name: string;
  taxId: string | null;
  address: string | null;
  phone: string | null;
  areaUnit: AreaUnit;
}

export interface MemberView {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  /** Todavía no ha cambiado su contraseña temporal. */
  pending: boolean;
  self: boolean;
}

/** La contraseña temporal solo se devuelve una vez; no se puede volver a consultar. */
export interface TemporaryPassword {
  member: MemberView;
  temporaryPassword: string;
}
