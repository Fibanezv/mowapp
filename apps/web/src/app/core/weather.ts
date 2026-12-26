import type { Weather } from '@mowapp/shared';
import type { IconName } from '../ui/icon';
import type { Site } from './sites';

type Day = Weather['days'][number];

/** Racha, en km/h, a partir de la que conviene no tratar ni trabajar en altura. */
export const STRONG_WIND = 50;

/** El tiempo de un sitio es el de la primera de sus parcelas que esté dibujada. */
export const placeOf = (site: Site) => site.plots.find((p) => p.center) ?? null;

/** Evita escribir «-0». */
export const whole = (n: number) => Math.round(n) + 0;

const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
/** De dónde viene el viento. */
export const windFrom = (degrees: number) => WINDS[Math.round(degrees / 45) % 8]!;

/** Lo que obliga a cambiar planes. */
export function alertsOf<T extends Pick<Day, 'min' | 'gustMax'>>(days: T[], name: (day: T) => string) {
  const names = (list: T[]) => list.map(name).join(', ');
  const frost = days.filter((d) => d.min <= 0);
  const wind = days.filter((d) => d.gustMax >= STRONG_WIND);
  const list: { icon: IconName; text: string }[] = [];
  if (frost.length) list.push({ icon: 'frost', text: `Helada: ${names(frost)}` });
  if (wind.length) list.push({ icon: 'wind', text: `Viento fuerte: ${names(wind)}` });
  return list;
}
