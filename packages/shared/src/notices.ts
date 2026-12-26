import { z } from 'zod';

/** `daily`: algo de la empresa que pide atención. `system`: lo que cuenta la propia aplicación. */
export type NoticeSource = 'daily' | 'system';
export type NoticeKind = 'task' | 'stock' | 'expiry' | 'payment' | 'incident' | 'welcome' | 'update';

export interface NoticeStep {
  title: string;
  link: string;
  done: boolean;
}
export interface NoticeView {
  /** Cambia si vuelve a pasar lo mismo, para que salga otra vez sin leer. */
  id: string;
  source: NoticeSource;
  kind: NoticeKind;
  title: string;
  text: string;
  /** Desde cuándo está. */
  date: string;
  /** Dirección de la aplicación en la que se resuelve o se ve. */
  link: string | null;
  action: string | null;
  urgent: boolean;
  read: boolean;
  steps: NoticeStep[];
}

export const noticesRead = z.object({
  ids: z.array(z.string().min(1).max(120)).min(1).max(500),
  read: z.boolean(),
});
export type NoticesRead = z.infer<typeof noticesRead>;
