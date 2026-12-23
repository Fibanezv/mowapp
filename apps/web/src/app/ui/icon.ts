import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Trazos de 24 × 24 con el mismo grosor y remate. */
const ICONS = {
  panel: 'M3 4l9-1v10l-9 2zM15 3l6 1v7l-6-1zM15 13l6 1v6l-6 1zM3 18l9-2v5l-9-1z',
  plots: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  work: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 15c0-3-2-6-7-6 0 4 2 6 7 6z',
  system: 'M4 4h7v7H4zM17.5 4a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM4 20l3.5-7 3.5 7zM14 14h6v6h-6z',
  search: 'M11 4a7 7 0 110 14 7 7 0 010-14zM16 16l5 5',
  sun: 'M12 8a4 4 0 110 8 4 4 0 010-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  check: 'M4 12.5l5 5L20 6.5',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4',
  grip: 'M8 5v.01M16 5v.01M8 12v.01M16 12v.01M8 19v.01M16 19v.01',
  table: 'M3 5h18v14H3zM3 10h18M9 10v9',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  alert: 'M12 3l10 18H2zM12 10v4M12 17.5v.01',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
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
  sack: 'M8 4h8l-2 4h-4zM10 8c-4 2-5 5-5 8 0 3 2 4 7 4s7-1 7-4c0-3-1-6-5-8',
  stock: 'M3 7.5L12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
  sales: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6',
  more: 'M4 7h16M4 12h16M4 17h16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
} as const;
export type IconName = keyof typeof ICONS;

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
