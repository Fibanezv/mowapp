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

/** Lo que obliga a cambiar planes ese día. */
export const alertsOf = ({
  min,
  gustMax,
}: Pick<Day, 'min' | 'gustMax'>): { icon: IconName; text: string }[] => [
  ...(min <= 0 ? [{ icon: 'frost' as const, text: 'Helada' }] : []),
  ...(gustMax >= STRONG_WIND
    ? [{ icon: 'wind' as const, text: `Viento fuerte, hasta ${whole(gustMax)} km/h` }]
    : []),
];
