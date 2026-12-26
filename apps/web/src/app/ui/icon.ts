import type { ItemCategory } from '@mowapp/shared';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Trazos de 24 × 24 con el mismo grosor y remate. */
const ICONS = {
  panel: 'M3 4l9-1v10l-9 2zM15 3l6 1v7l-6-1zM15 13l6 1v6l-6 1zM3 18l9-2v5l-9-1z',
  plots: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  farm: 'M3 21V10l9-6 9 6v11zM8 21v-8h8v8M8 13l8 8M16 13l-8 8',
  plot: 'M3.500 7.500L19 4l2 13.500L5 21zM8.500 6.500l2 13.300M14 5.200l2 13.300',
  crop: 'M12 22V10M12 2a6.500 6.500 0 110 13 6.500 6.500 0 010-13zM12 13l3-3M12 11L9.500 8.500',
  work: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 15c0-3-2-6-7-6 0 4 2 6 7 6z',
  system: 'M4 4h7v7H4zM17.5 4a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM4 20l3.5-7 3.5 7zM14 14h6v6h-6z',
  search: 'M11 4a7 7 0 110 14 7 7 0 010-14zM16 16l5 5',
  sun: 'M12 8a4 4 0 110 8 4 4 0 010-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  check: 'M4 12.5l5 5L20 6.5',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  edit: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4',
  grip: 'M8 5v.01M16 5v.01M8 12v.01M16 12v.01M8 19v.01M16 19v.01',
  cards: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M9 6h12M9 12h12M9 18h12M4 6v.01M4 12v.01M4 18v.01',
  archive: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  table: 'M3 5h18v14H3zM3 10h18M9 10v9',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  bell: 'M6 17V11a6 6 0 0112 0v6l1.5 2h-15zM10 21.5h4M12 5V3',
  alert: 'M12 3l10 18H2zM12 10v4M12 17.5v.01',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  sort: 'M7 10l5-5 5 5M7 14l5 5 5-5',
  wind: 'M3 9h11a3 3 0 10-3-3M3 14h15a3 3 0 11-3 3M3 19h7',
  team: 'M9 5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5.5a3.2 3.2 0 010 6M18 14.5c2.3.8 3.5 2.7 3.5 5.5',
  company: 'M4 21V9l8-5 8 5v12M2 21h20M9 21v-6h6v6',
  person: 'M12 4a4 4 0 110 8 4 4 0 010-8zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7',
  exit: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  today: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3.5 2',
  agenda: 'M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3',
  repeat: 'M5 11a7 7 0 0112-4l2 2M19 5v4h-4M19 13a7 7 0 01-12 4l-2-2M5 19v-4h4',
  water: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z',
  harvest: 'M4 10h16l-2 10H6zM8 10c0-4 2-6 4-6s4 2 4 6',
  product: 'M3 8h18v11H3zM3 13.500h18M7 8V5h10v3',
  sack: 'M8 4h8l-2 4h-4zM10 8c-4 2-5 5-5 8 0 3 2 4 7 4s7-1 7-4c0-3-1-6-5-8',
  stock: 'M3 7.5L12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
  more: 'M5 11a1 1 0 110 2 1 1 0 010-2zM12 11a1 1 0 110 2 1 1 0 010-2zM19 11a1 1 0 110 2 1 1 0 010-2z',
  filter: 'M3 6h18M6.5 12h11M10 18h4',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  phone: 'M5 3h4l2 5-2.5 1.500a12 12 0 006 6L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  print: 'M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  tool: 'M20 7.500a5 5 0 01-6.7 4.700L7 18.500a2.1 2.1 0 01-3-3l6.3-6.300A5 5 0 0116.5 3L13.5 6l.7 3 3 .7z',
  rain: 'M7 14.5a3.7 3.7 0 01-.3-7.4 5.5 5.5 0 0110.6-1 4.3 4.3 0 01-.3 8.4zM8 18l-1 3M12.5 18l-1 3M17 18l-1 3',
  frost:
    'M12 2.500v19M3.8 7.300l16.4 9.400M20.2 7.300L3.8 16.700M9.5 4.500L12 7l2.5-2.500M9.5 19.500L12 17l2.5 2.500M4 11.500l3.2-1L6.5 7M20 12.500l-3.2 1 .7 3.500M20 11.500l-3.2-1 .7-3.500M4 12.500l3.2 1-.7 3.5',
  sales: 'M5 11v9h14v-9M3 10l2.5-6h13L21 10a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0z',
  orders: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6M9 16h4',
  customers:
    'M3 5h18v14H3zM8.5 8.500a2 2 0 110 4 2 2 0 010-4zM5.5 16c.5-1 1.5-1.5 3-1.500s2.5.5 3 1.500M15 10h3M15 14h3',
  truck:
    'M2 6h12v11H2zM14 10h4.500l3.500 3.500V17h-8zM6.500 15.500a2 2 0 110 4 2 2 0 010-4zM17.500 15.500a2 2 0 110 4 2 2 0 010-4z',
  payments: 'M3 6h18v12H3zM12 9.500a2.5 2.5 0 110 5 2.5 2.5 0 010-5zM6.5 12v.01M17.5 12v.01',
} as const;
export type IconName = keyof typeof ICONS;
export const CATEGORY_ICONS: Record<ItemCategory, IconName> = {
  insumo: 'sack',
  cosecha: 'product',
  material: 'tool',
};
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

@Component({
  selector: 'mw-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg
    [attr.width]="size()"
    [attr.height]="size()"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path [attr.d]="path()" />
  </svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(20);
  protected readonly path = computed(() => ICONS[this.name()]);
}
