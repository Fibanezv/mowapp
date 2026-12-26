import { z } from 'zod';
import { CROP_FAMILIES } from './crops.js';

/* Dibujos que se pueden elegir para cada cosa. Vacío: el que le corresponde por su nombre o sus datos. */

/** Terrenos: parcelas, cultivos y campañas. Los de `CROP_FAMILIES` también salen solos del nombre del cultivo. */
export const LAND_DESIGNS = [
  ...CROP_FAMILIES,
  'flores',
  'dehesa',
  'rastrojo',
  'arrozal',
  'terrazas',
  'citricos',
  'colmenas',
  'lineas',
  'ondas',
  'cuadros',
  'lunares',
  'hojas',
  'relieve',
] as const;
export type LandDesign = (typeof LAND_DESIGNS)[number];

/** Paisajes de una finca. Sin elegir, se dibuja el plano de sus parcelas. */
export const FARM_DESIGNS = [
  'caserio',
  'naves',
  'rio',
  'balsa',
  'arboleda',
  'colinas',
  'sierra',
  'llanura',
  'vinedo',
  'olivos',
] as const;
export type FarmDesign = (typeof FARM_DESIGNS)[number];

/** Artículos del almacén. */
export const GOODS_DESIGNS = [
  'cajas-verdura',
  'cajas-rojo',
  'cajas-uva',
  'cajas-oliva',
  'cajas-dorado',
  'cajas-seco',
  'cajas-patata',
  'cajas-trufa',
  'sacos',
  'bidones',
  'carton',
  'herramientas',
  'cestas',
  'balas',
  'semilleros',
  'botellas',
  'bobinas',
  'maquinaria',
  'tarro',
  'aceite',
  'garrafa',
  'paquete',
  'manzana',
  'racimo',
  'espiga',
  'gota',
  'brote',
] as const;
export type GoodsDesign = (typeof GOODS_DESIGNS)[number];

/** Vacío o sin enviar: el dibujo automático. */
export const optionalDesign = <const T extends readonly [string, ...string[]]>(designs: T) =>
  z
    .union([z.enum(designs), z.literal(''), z.null()], 'Elige un dibujo de la lista')
    .default(null)
    .transform((v): T[number] | null => (v || null) as T[number] | null);
