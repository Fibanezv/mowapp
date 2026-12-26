import type { FarmDesign, GoodsDesign, LandDesign } from '@mowapp/shared';

export interface DesignOption<K extends string = string> {
  value: K;
  label: string;
}
export interface DesignGroup<K extends string = string> {
  title: string;
  options: DesignOption<K>[];
}
const group = <K extends string>(title: string, labels: Partial<Record<K, string>>): DesignGroup<K> => ({
  title,
  options: Object.entries(labels).map(([value, label]) => ({ value: value as K, label: label as string })),
});

/** Los dibujos que se pueden elegir, con su nombre. */
export const DESIGNS: {
  land: DesignGroup<LandDesign>[];
  farm: DesignGroup<FarmDesign>[];
  goods: DesignGroup<GoodsDesign>[];
} = {
  land: [
    group('Cultivos', {
      encinar: 'Encinas',
      olivar: 'Olivar',
      almendro: 'Almendros',
      frutales: 'Frutales',
      citricos: 'Cítricos',
      vina: 'Viña',
      lavanda: 'Aromáticas',
      cereal: 'Cereal',
      rastrojo: 'Rastrojo',
      maiz: 'Maíz',
      girasol: 'Girasol',
      arrozal: 'Arrozal',
      patata: 'Patata',
      huerta: 'Huerta',
      invernadero: 'Invernadero',
      otro: 'Hileras',
    }),
    group('Terrenos', {
      pradera: 'Pradera',
      flores: 'Pradera con flores',
      colmenas: 'Colmenas',
      dehesa: 'Dehesa',
      monte: 'Monte',
      terrazas: 'Terrazas',
      barbecho: 'Barbecho',
    }),
    group('Sencillos', {
      ondas: 'Ondas',
      lineas: 'Líneas',
      relieve: 'Relieve',
      hojas: 'Hojas',
      cuadros: 'Cuadros',
      lunares: 'Lunares',
    }),
  ],
  farm: [
    group('Desde arriba', {
      caserio: 'Casa y campos',
      naves: 'Naves',
      rio: 'Río',
      balsa: 'Balsa',
      arboleda: 'Arboleda',
    }),
    group('Paisajes', {
      colinas: 'Colinas',
      sierra: 'Sierra',
      llanura: 'Llanura',
      vinedo: 'Viñedo',
      olivos: 'Olivos',
    }),
  ],
  goods: [
    group('Cosecha', {
      'cajas-verdura': 'Verdura',
      'cajas-rojo': 'Fruta roja',
      'cajas-uva': 'Uva',
      'cajas-oliva': 'Oliva',
      'cajas-dorado': 'Grano',
      'cajas-seco': 'Fruto seco',
      'cajas-patata': 'Patata',
      'cajas-trufa': 'Trufa',
      cestas: 'Cestas',
      balas: 'Balas de paja',
    }),
    group('Envases y material', {
      sacos: 'Sacos',
      bidones: 'Bidones',
      carton: 'Cajas de cartón',
      botellas: 'Botellas',
      bobinas: 'Bobinas',
      semilleros: 'Semilleros',
      herramientas: 'Herramientas',
      maquinaria: 'Maquinaria',
    }),
    group('Sencillos', {
      tarro: 'Tarro',
      aceite: 'Aceite',
      garrafa: 'Garrafa',
      paquete: 'Paquete',
      manzana: 'Manzana',
      racimo: 'Racimo',
      espiga: 'Espiga',
      brote: 'Planta',
      gota: 'Líquido',
    }),
  ],
};
export type DesignKind = keyof typeof DESIGNS;
