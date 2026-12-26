import { z } from 'zod';
import { IRRIGATIONS, PLANTING_STATUSES, type PlantingStatus } from './catalog.js';
import { FARM_DESIGNS, type FarmDesign, LAND_DESIGNS, type LandDesign, optionalDesign } from './designs.js';
import { ringProblem } from './geo.js';
import { nameInput, optionalDate, optionalId, optionalNumber, optionalText, requiredId } from './inputs.js';

/* Campo: fincas, parcelas, cultivos, campañas y siembras. */

export const farmInput = z.object({
  name: nameInput,
  location: optionalText(120),
  design: optionalDesign(FARM_DESIGNS),
  notes: optionalText(2000),
});
export type FarmInput = z.infer<typeof farmInput>;

const position = z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)]);

export const plotInput = z.object({
  name: nameInput,
  farmId: optionalId,
  location: optionalText(120),
  /** Superficie escrita a mano, en hectáreas. Vacía: se usa la del contorno. */
  declaredAreaHa: optionalNumber(50_000, { decimals: 4 }),
  irrigation: z
    .union([z.enum(IRRIGATIONS), z.literal(''), z.null()], 'Elige una opción de la lista')
    .transform((v) => v || null),
  soil: optionalText(80),
  reference: optionalText(60),
  design: optionalDesign(LAND_DESIGNS),
  notes: optionalText(2000),
  /** Vértices sin repetir el primero. Vacío: parcela sin dibujar. */
  ring: z
    .array(position)
    .max(500, 'El contorno tiene demasiados puntos')
    .superRefine((points, ctx) => {
      const problem = points.length ? ringProblem(points) : null;
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
});
export type PlotInput = z.infer<typeof plotInput>;

export const cropInput = z.object({
  name: nameInput,
  permanent: z.boolean(),
  design: optionalDesign(LAND_DESIGNS),
  varieties: z
    .array(z.string().trim().min(1).max(120, 'Es demasiado largo'))
    .max(100, 'Son demasiadas variedades')
    .transform((list) => {
      const seen = new Set<string>();
      return list.filter((v) => !seen.has(v.toLocaleLowerCase('es')) && seen.add(v.toLocaleLowerCase('es')));
    }),
});
export type CropInput = z.infer<typeof cropInput>;

export const campaignInput = z
  .object({
    name: nameInput,
    startDate: optionalDate,
    endDate: optionalDate,
    design: optionalDesign(LAND_DESIGNS),
  })
  .refine((c) => !c.startDate || !c.endDate || c.startDate <= c.endDate, {
    path: ['endDate'],
    message: 'Tiene que ser posterior al inicio',
  });
export type CampaignInput = z.infer<typeof campaignInput>;

export const plantingInput = z
  .object({
    plotId: requiredId,
    cropId: requiredId,
    variety: optionalText(120),
    campaignId: optionalId,
    status: z.enum(PLANTING_STATUSES),
    plantedAt: optionalDate,
    finishedAt: optionalDate,
    plantCount: optionalNumber(10_000_000, { decimals: 0 }),
    spacing: optionalText(40),
    notes: optionalText(2000),
  })
  .refine((p) => p.status !== 'finished' || p.finishedAt, {
    path: ['finishedAt'],
    message: 'Indica cuándo terminó',
  })
  .refine((p) => !p.plantedAt || !p.finishedAt || p.status !== 'finished' || p.plantedAt <= p.finishedAt, {
    path: ['finishedAt'],
    message: 'Tiene que ser posterior a la siembra',
  })
  .transform((p) => (p.status === 'finished' ? p : { ...p, finishedAt: null }));
export type PlantingInput = z.infer<typeof plantingInput>;

export const archivedQuery = z.object({
  archived: z.enum(['true', 'false']).default('false'),
});
export const plantingQuery = z.object({
  plotId: z.uuid().optional(),
  cropId: z.uuid().optional(),
  campaignId: z.uuid().optional(),
  status: z.enum(PLANTING_STATUSES).optional(),
});
export type PlantingQuery = z.infer<typeof plantingQuery>;

export interface FarmView {
  id: string;
  name: string;
  location: string | null;
  design: FarmDesign | null;
  notes: string | null;
  archived: boolean;
  plots: number;
  areaHa: number;
}

export interface CropView {
  id: string;
  name: string;
  /** Leñosos y otros que duran varios años: no van ligados a una campaña. */
  permanent: boolean;
  design: LandDesign | null;
  varieties: string[];
  archived: boolean;
  /** Siembras y plantaciones que lo usan. */
  plantings: number;
}

export interface CampaignView {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  closed: boolean;
  design: LandDesign | null;
  plantings: number;
}

export interface PlantingView {
  id: string;
  plotId: string;
  plotName: string;
  cropId: string;
  crop: string;
  permanent: boolean;
  variety: string | null;
  campaignId: string | null;
  campaign: string | null;
  /** De una campaña cerrada: no se puede cambiar. */
  locked: boolean;
  status: PlantingStatus;
  plantedAt: string | null;
  finishedAt: string | null;
  plantCount: number | null;
  spacing: string | null;
  notes: string | null;
}
