import { isLow, ITEM_CATEGORY_LABELS, type ItemView } from '@mowapp/shared';
import { quantity } from '../core/format';
import type { ListItem } from '../widgets/listing';

/** Artículos con lo que queda de cada uno; primero los que están por debajo del mínimo. */
export const itemCards = (items: ItemView[]) =>
  items
    .map((item): ListItem => {
      const warn = isLow(item);
      return {
        id: item.id,
        name: item.name,
        link: ['/almacen/articulos', item.id],
        detail: warn
          ? `Bajo mínimo de ${quantity(item.min, item.unit)}`
          : (item.crop ?? ITEM_CATEGORY_LABELS[item.category]),
        warn,
        value: quantity(item.quantity, item.unit),
        art: { goods: [item] },
      };
    })
    .sort((a, b) => Number(b.warn) - Number(a.warn) || a.name.localeCompare(b.name));
