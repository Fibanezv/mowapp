import type { Role } from './catalog.js';

/** Quién puede hacer qué. La API lo aplica y la interfaz lo usa para mostrar u ocultar acciones. */
export const PERMISSIONS = {
  'organization.edit': ['owner'],
  'team.manage': ['owner'],
  /** Fincas, parcelas, cultivos, campañas y siembras. */
  'field.edit': ['owner', 'manager'],
  'campaign.reopen': ['owner'],
  'sales.view': ['owner', 'manager', 'sales'],
  /** Clientes, pedidos, devoluciones y cobros. Entregar un pedido mueve las existencias. */
  'sales.manage': ['owner', 'manager', 'sales'],
  'tasks.complete': ['owner', 'manager', 'worker'],
  'tasks.manage': ['owner', 'manager'],
  /** Anotar labores y corregir las propias. */
  'activities.register': ['owner', 'manager', 'worker'],
  /** Corregir y borrar las de cualquiera. */
  'activities.manage': ['owner', 'manager'],
  /** Artículos, lotes y movimientos a mano. Los insumos y la cosecha van con el permiso de la labor. */
  'stock.manage': ['owner', 'manager'],
  /** Proveedores, compras, gastos y costes. Recibir una compra mueve las existencias. */
  'costs.manage': ['owner', 'manager'],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);
