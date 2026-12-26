export const ROLES = ['owner', 'manager', 'worker', 'sales', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const TASK_STATUSES = ['pending', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ['low', 'normal', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = { low: 'Baja', normal: 'Normal', high: 'Alta' };
export const TASK_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  done: 'Hecha',
};

export const REPEATS = ['weekly', 'biweekly', 'monthly', 'yearly'] as const;
export type Repeat = (typeof REPEATS)[number];
export const REPEAT_LABELS: Record<Repeat, string> = {
  weekly: 'Cada semana',
  biweekly: 'Cada dos semanas',
  monthly: 'Cada mes',
  yearly: 'Cada año',
};

export const ACTIVITY_KINDS = ['labor', 'riego', 'insumo', 'incidencia', 'cosecha'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  labor: 'Labor',
  riego: 'Riego',
  insumo: 'Tratamiento',
  incidencia: 'Incidencia',
  cosecha: 'Cosecha',
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Propietario',
  manager: 'Gestión',
  worker: 'Campo',
  sales: 'Ventas',
  viewer: 'Consulta',
};
export const ROLE_HELP: Record<Role, string> = {
  owner: 'Puede hacer todo, también gestionar el equipo y los datos de la empresa.',
  manager: 'Planifica el trabajo y lleva el almacén, las compras, los costes y las ventas.',
  worker: 'Completa tareas y anota labores, con lo que gastan del almacén. No ve las ventas.',
  sales: 'Lleva clientes, pedidos y cobros.',
  viewer: 'Consulta la finca sin cambiar nada. No ve las ventas.',
};

export const AREA_UNITS = ['ha', 'm2'] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];
export const AREA_UNIT_LABELS: Record<AreaUnit, string> = {
  ha: 'Hectáreas (ha)',
  m2: 'Metros cuadrados (m²)',
};

export const IRRIGATIONS = ['secano', 'goteo', 'aspersion', 'superficie'] as const;
export type Irrigation = (typeof IRRIGATIONS)[number];
export const IRRIGATION_LABELS: Record<Irrigation, string> = {
  secano: 'Secano',
  goteo: 'Goteo',
  aspersion: 'Aspersión',
  superficie: 'A manta o por surcos',
};

export const PLANTING_STATUSES = ['planned', 'active', 'finished'] as const;
export type PlantingStatus = (typeof PLANTING_STATUSES)[number];
export const PLANTING_LABELS: Record<PlantingStatus, string> = {
  planned: 'Previsto',
  active: 'En curso',
  finished: 'Terminado',
};

export const ITEM_CATEGORIES = ['insumo', 'cosecha', 'material'] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];
export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  insumo: 'Consumible',
  cosecha: 'Producto',
  material: 'Herramienta',
};

export const MOVEMENT_KINDS = ['entrada', 'salida', 'ajuste'] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];
export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
};

export const ORDER_STATUSES = ['draft', 'confirmed', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Borrador',
  confirmed: 'Confirmado',
  delivered: 'Entregado',
  cancelled: 'Anulado',
};

export const PAYMENT_METHODS = ['efectivo', 'transferencia', 'tarjeta', 'bizum', 'otro'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  bizum: 'Bizum',
  otro: 'Otra',
};

export const PURCHASE_STATUSES = ['pending', 'received'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  pending: 'Por recibir',
  received: 'Recibida',
};

export const EXPENSE_CATEGORIES = [
  'servicios',
  'maquinaria',
  'combustible',
  'agua',
  'energia',
  'transporte',
  'arrendamiento',
  'seguros',
  'impuestos',
  'otros',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  servicios: 'Trabajos contratados',
  maquinaria: 'Maquinaria y reparaciones',
  combustible: 'Combustible',
  agua: 'Agua',
  energia: 'Electricidad',
  transporte: 'Transporte',
  arrendamiento: 'Arrendamiento',
  seguros: 'Seguros',
  impuestos: 'Impuestos y tasas',
  otros: 'Otros gastos',
};
