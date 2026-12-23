export const ROLES = ['owner', 'manager', 'worker', 'sales', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const TASK_STATUSES = ['pending', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ['low', 'normal', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ACTIVITY_KINDS = ['labor', 'riego', 'insumo', 'incidencia', 'cosecha'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  labor: 'Labor',
  riego: 'Riego',
  insumo: 'Insumo',
  incidencia: 'Incidencia',
  cosecha: 'Cosecha',
};
