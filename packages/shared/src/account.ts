import { z } from 'zod';
import { AREA_UNITS, type AreaUnit, type Role, ROLES } from './catalog.js';
import { nameInput as name, optionalText, unitPriceInput } from './inputs.js';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Es demasiado largo')
  .pipe(z.email('Escribe un correo válido'));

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
  taxId: optionalText(20),
  address: optionalText(200),
  phone: optionalText(40),
  areaUnit: z.enum(AREA_UNITS),
  /** Euros que cuesta una hora de trabajo. Se aplica a las labores nuevas. */
  hourCost: unitPriceInput.optional(),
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
  /** `null` si no está puesto o si quien consulta no lleva los costes. */
  hourCost: number | null;
}

export interface MemberView {
  id: string;
  /** Con el que se le asignan tareas y se firman labores. */
  userId: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  /** Todavía no ha cambiado su contraseña temporal. */
  pending: boolean;
  self: boolean;
}

/** Lo que ha hecho una persona en un mes. */
export interface TeamFigure {
  /** AAAA-MM */
  month: string;
  userId: string;
  /** Labores que ha anotado y las horas de todos los que trabajaron en ellas. */
  activities: number;
  minutes: number;
  tasks: number;
}

/** La contraseña temporal solo se devuelve una vez; no se puede volver a consultar. */
export interface TemporaryPassword {
  member: MemberView;
  temporaryPassword: string;
}
