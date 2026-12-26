import { z } from 'zod';

/** Parte de la aplicación a la que pertenece un aviso. `mowapp`: lo que cuenta la propia aplicación. */
export const NOTICE_SECTIONS = [
  'agenda',
  'campo',
  'almacen',
  'ventas',
  'costes',
  'equipo',
  'mowapp',
] as const;
export type NoticeSection = (typeof NOTICE_SECTIONS)[number];

/** De qué es. Cada persona solo recibe los de lo que puede consultar o resolver. */
export type NoticeKind =
  | 'task'
  | 'plot'
  | 'planting'
  | 'crop'
  | 'campaign'
  | 'harvest'
  | 'incident'
  | 'item'
  | 'stock'
  | 'expiry'
  | 'lot'
  | 'payment'
  | 'order'
  | 'customer'
  | 'price'
  | 'purchase'
  | 'supplier'
  | 'member'
  | 'welcome'
  | 'update';

export interface NoticeStep {
  title: string;
  link: string;
  done: boolean;
}
export interface NoticeView {
  /** Empieza por la clase y el elemento. Cambia si vuelve a pasar lo mismo, para que salga sin leer. */
  id: string;
  section: NoticeSection;
  kind: NoticeKind;
  title: string;
  text: string;
  /** Desde cuándo está o, si ya se ha completado, cuándo. */
  date: string;
  /** Dónde se resuelve o se ve. El primero es el principal. */
  links: { label: string; to: string }[];
  /** Cada cosa que falta, si el aviso junta varias. */
  details: { label: string; to: string }[];
  urgent: boolean;
  read: boolean;
  /** Los que piden hacer algo. `null`: solo informan. */
  state: 'pending' | 'done' | null;
  steps: NoticeStep[];
}

export const noticesRead = z.object({
  ids: z.array(z.string().min(1).max(120)).min(1).max(2000),
  read: z.boolean(),
});
export type NoticesRead = z.infer<typeof noticesRead>;
