import type { Role } from './catalog.js';

/** Quién puede hacer qué. La API lo aplica y la interfaz lo usa para mostrar u ocultar acciones. */
export const PERMISSIONS = {
  'organization.edit': ['owner'],
  'team.manage': ['owner'],
  'sales.view': ['owner', 'manager', 'sales'],
  'tasks.complete': ['owner', 'manager', 'worker'],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);
