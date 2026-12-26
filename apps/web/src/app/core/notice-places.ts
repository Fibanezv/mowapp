import type { NoticeKind, NoticeSection, NoticeView } from '@mowapp/shared';
import type { IconName } from '../ui/icon';

interface NoticePlace {
  /** Va en la dirección de Avisos. */
  id: string;
  label: string;
  icon: IconName;
  /** Página del menú donde se cuentan los suyos. */
  path: string;
  sections: NoticeSection[];
  /** Solo estos; sin ellos, todos los de la sección. */
  kinds?: NoticeKind[];
}

/** De qué partes de la aplicación hay avisos. Las que están dentro de otra llevan `kinds`. */
export const NOTICE_PLACES: NoticePlace[] = [
  { id: 'agenda', label: 'Agenda', icon: 'agenda', path: '/agenda', sections: ['agenda'] },
  { id: 'campo', label: 'Campo', icon: 'plots', path: '/campo', sections: ['campo'] },
  {
    id: 'parcelas',
    label: 'Parcelas',
    icon: 'plot',
    path: '/campo/parcelas',
    sections: ['campo'],
    kinds: ['plot', 'planting'],
  },
  {
    id: 'cultivos',
    label: 'Cultivos',
    icon: 'crop',
    path: '/campo/cultivos',
    sections: ['campo'],
    kinds: ['crop'],
  },
  {
    id: 'campanas',
    label: 'Campañas',
    icon: 'repeat',
    path: '/campo/campanas',
    sections: ['campo'],
    kinds: ['campaign'],
  },
  {
    id: 'cosechas',
    label: 'Cosechas',
    icon: 'harvest',
    path: '/campo/cosechas',
    sections: ['campo'],
    kinds: ['harvest'],
  },
  {
    id: 'labores',
    label: 'Labores',
    icon: 'work',
    path: '/campo/labores',
    sections: ['campo', 'costes'],
    kinds: ['incident', 'price'],
  },
  { id: 'almacen', label: 'Almacén', icon: 'stock', path: '/almacen', sections: ['almacen'] },
  {
    id: 'lotes',
    label: 'Lotes',
    icon: 'orders',
    path: '/almacen/lotes',
    sections: ['almacen'],
    kinds: ['lot', 'expiry'],
  },
  { id: 'costes', label: 'Costes', icon: 'payments', path: '/costes', sections: ['costes'] },
  {
    id: 'proveedores',
    label: 'Proveedores',
    icon: 'truck',
    path: '/proveedores',
    sections: ['costes'],
    kinds: ['supplier'],
  },
  { id: 'ventas', label: 'Ventas', icon: 'sales', path: '/ventas', sections: ['ventas'] },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: 'customers',
    path: '/clientes',
    sections: ['ventas'],
    kinds: ['customer'],
  },
  {
    id: 'empresa',
    label: 'Empresa',
    icon: 'company',
    path: '/empresa',
    sections: ['costes', 'ventas', 'equipo'],
  },
  { id: 'equipo', label: 'Equipo', icon: 'team', path: '/equipo', sections: ['equipo'] },
  { id: 'mowapp', label: 'Mowapp', icon: 'system', path: '', sections: ['mowapp'] },
];

/** Las secciones en las que se reparten los avisos, sin repetir ninguno. */
export const NOTICE_GROUPS = NOTICE_PLACES.filter((p) => !p.kinds && p.sections.length === 1);

export const inNoticePlace = (n: Pick<NoticeView, 'section' | 'kind'>, place: NoticePlace) =>
  place.sections.includes(n.section) && (!place.kinds || place.kinds.includes(n.kind));
