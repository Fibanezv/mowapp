import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type ActivityInput,
  activityInput,
  type ActivityQuery,
  activityQuery,
  type ActivityView,
  can,
  type HarvestTotal,
  hoursArePaid,
  type Page,
  type PeriodQuery,
  type HarvestQuery,
  harvestQuery,
  sameUnit,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, OrgId, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { fieldError } from '../../common/errors.js';
import { activityInclude, activityView, live, toNumber } from '../../common/mappers.js';
import { inPlace, inUse, mustExist, openCampaign, pickPlanting, pickPlot } from '../../common/owned.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { amount, settleInputs, storedFrom, storeHarvest } from '../stock/ledger.js';
import { lockTask, setStatus } from '../tasks/progress.js';

const between = ({ from, to }: PeriodQuery) =>
  from || to
    ? { performedAt: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) } }
    : {};

/** Suma una cantidad a la parte que lleva ese nombre. */
function share<T extends string | null>(parts: { name: T; quantity: number }[], name: T, quantity: number) {
  if (quantity <= 0) return;
  const part = parts.find((p) => p.name === name);
  if (part) part.quantity = +(part.quantity + quantity).toFixed(3);
  else parts.push({ name, quantity: +quantity.toFixed(3) });
}

@Controller('activities')
export class ActivitiesController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Audit) private readonly audit: Audit,
  ) {}

  @Anyone()
  @Get()
  async list(
    @Who() who: Identity,
    @Query(new ZodPipe(activityQuery)) query: ActivityQuery,
  ): Promise<Page<ActivityView>> {
    const { page, pageSize, q, kind, sort, authorId } = query;
    const where: Prisma.ActivityWhereInput = {
      organizationId: who.organizationId,
      ...between(query),
      ...(kind && { kind }),
      ...(authorId && { createdById: authorId }),
      ...inPlace(query),
      ...(q && {
        OR: [
          { notes: { contains: q } },
          { plot: { name: { contains: q } } },
          { movements: { some: { item: { name: { contains: q } }, ...live } } },
          { planting: { crop: { name: { contains: q } } } },
        ],
      }),
    };
    const dir = sort.startsWith('-') ? 'desc' : 'asc';
    const field = sort.replace('-', '');
    const order: Prisma.ActivityOrderByWithRelationInput =
      field === 'plot'
        ? { plot: { name: dir } }
        : field === 'minutes'
          ? { durationMinutes: dir }
          : { performedAt: dir };
    const [rows, total] = await this.db.$transaction([
      this.db.activity.findMany({
        where,
        include: activityInclude,
        orderBy: [order, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.activity.count({ where }),
    ]);
    return { items: rows.map(activityView(who)), total, page, pageSize };
  }

  /** Totales cosechados por cultivo, con el reparto por parcela. */
  @Anyone()
  @Get('harvests')
  async harvests(
    @OrgId() organizationId: string,
    @Query(new ZodPipe(harvestQuery)) query: HarvestQuery,
  ): Promise<HarvestTotal[]> {
    const rows = await this.db.activity.findMany({
      where: {
        organizationId,
        kind: 'cosecha',
        quantity: { not: null },
        ...between(query),
        ...inPlace(query),
      },
      include: activityInclude,
    });
    const totals = new Map<string, HarvestTotal>();
    for (const row of rows) {
      const crop = row.planting?.crop.name ?? null;
      const unit = row.quantityUnit ?? '';
      const quantity = toNumber(row.quantity)!;
      const key = `${crop}|${unit}`;
      const total = totals.get(key) ?? {
        crop,
        unit,
        quantity: 0,
        harvests: 0,
        plots: [],
        stored: 0,
        destinations: [],
        qualities: [],
      };
      total.quantity = +(total.quantity + quantity).toFixed(2);
      total.harvests++;
      const stored = Math.min(
        quantity,
        row.movements.reduce((sum, m) => sum + Math.max(0, m.delta.toNumber()), 0),
      );
      total.stored = +(total.stored + stored).toFixed(3);
      share(total.plots, row.plot.name, quantity);
      share(total.qualities, row.quality, quantity);
      share(total.destinations, row.destination, quantity - stored);
      totals.set(key, total);
    }
    for (const { plots, qualities, destinations } of totals.values())
      for (const parts of [plots, qualities, destinations]) parts.sort((a, b) => b.quantity - a.quantity);
    return [...totals.values()].sort((a, b) => (a.crop ?? 'zz').localeCompare(b.crop ?? 'zz', 'es'));
  }

  @Anyone()
  @Get(':id')
  async read(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<ActivityView> {
    const { organizationId } = who;
    const row = await this.db.activity.findFirst({
      where: { id, organizationId },
      include: activityInclude,
    });
    return activityView(who)(mustExist(row));
  }

  @Allow('activities.register')
  @Post()
  async create(
    @Who() who: Identity,
    @Body(new ZodPipe(activityInput)) input: ActivityInput,
  ): Promise<ActivityView> {
    const { organizationId, userId } = who;
    const taskId = input.taskId ?? null;
    const row = await this.audit.run(who, 'activity.create', null, async (tx) => {
      if (taskId) {
        await lockTask(tx, organizationId, taskId);
        if (await tx.activity.count({ where: { taskId } }))
          throw new ConflictException('Esta tarea ya tiene su labor registrada');
        await setStatus(tx, organizationId, taskId, 'done');
      }
      const data = await this.columns(tx, who, input);
      const { id } = await tx.activity.create({
        data: { ...data, organizationId, taskId, createdById: userId },
      });
      return this.stock(tx, who, id, input);
    });
    return activityView(who)(row);
  }

  @Allow('activities.register')
  @Put(':id')
  async update(
    @Who() who: Identity,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(activityInput)) input: ActivityInput,
  ): Promise<ActivityView> {
    const row = await this.audit.run(who, 'activity.update', id, async (tx) => {
      const before = await this.editable(tx, who, id);
      const data = await this.columns(tx, who, input, before);
      const stored = await storedFrom(tx, id);
      if (stored) {
        if (
          data.kind !== before.kind ||
          data.plotId !== before.plotId ||
          !sameUnit(data.quantityUnit, before.quantityUnit)
        )
          throw inUse(
            'Esta cosecha ya está en el almacén. Para cambiar el tipo, la parcela o la unidad, anula antes su entrada.',
          );
        if ((data.quantity ?? 0) < stored)
          throw fieldError(
            'quantity',
            `Ya han entrado ${amount(stored, before.quantityUnit ?? '')} en el almacén`,
          );
      }
      await tx.activity.update({ where: { id }, data });
      return this.stock(tx, who, id, input);
    });
    return activityView(who)(row);
  }

  @Allow('activities.register')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.audit.run(who, 'activity.delete', id, async (tx) => {
      await this.editable(tx, who, id);
      if (await storedFrom(tx, id))
        throw inUse('Esta cosecha está en el almacén. Para borrarla, anula antes su entrada.');
      const row = await tx.activity.findUniqueOrThrow({ where: { id }, include: { plot: true } });
      await settleInputs(tx, who, row, []);
      await tx.activity.delete({ where: { id } });
    });
  }

  /** Descuenta los insumos y, si es una cosecha, guarda lo que se haya indicado. */
  private async stock(tx: Prisma.TransactionClient, who: Identity, id: string, input: ActivityInput) {
    const row = await tx.activity.findUniqueOrThrow({ where: { id }, include: { plot: true } });
    await settleInputs(tx, who, row, input.inputs);
    if (input.entry) await storeHarvest(tx, who, row, input.entry);
    return tx.activity.findUniqueOrThrow({ where: { id }, include: activityInclude });
  }

  /** Bloquea la labor: dos cambios a la vez no descuentan ni guardan dos veces lo mismo. */
  private async editable(tx: Prisma.TransactionClient, who: Identity, id: string) {
    const { organizationId } = who;
    await tx.$queryRaw`SELECT id FROM activities WHERE id = ${id} AND organization_id = ${organizationId} FOR UPDATE`;
    const row = mustExist(
      await tx.activity.findFirst({ where: { id, organizationId }, include: { planting: true } }),
    );
    if (!can(who.role, 'activities.manage') && row.createdById !== who.userId)
      throw new ForbiddenException('Solo puedes cambiar las labores que has anotado tú');
    await openCampaign(tx, organizationId, row.planting?.campaignId ?? null);
    return row;
  }

  /** El precio de la hora se queda con la labor: cambiar el de la empresa no toca lo ya anotado. */
  private async hourCost(
    tx: Prisma.TransactionClient,
    who: Identity,
    { kind, hourCost }: ActivityInput,
    before?: { kind: string; hourCost: Prisma.Decimal | null },
  ) {
    if (can(who.role, 'costs.manage') && hourCost !== undefined) {
      if (hourCost !== null) return hourCost;
    } else if (before && hoursArePaid(before.kind) === hoursArePaid(kind)) return before.hourCost;
    if (!hoursArePaid(kind)) return null;
    const { organizationId: id } = who;
    return (await tx.organization.findUniqueOrThrow({ where: { id } })).hourCost;
  }

  private async columns(
    tx: Prisma.TransactionClient,
    who: Identity,
    input: ActivityInput,
    before?: { plotId: string; kind: string; hourCost: Prisma.Decimal | null },
  ) {
    const { organizationId } = who;
    await pickPlot(tx, organizationId, input.plotId, before?.plotId);
    if (input.plantingId) await pickPlanting(tx, organizationId, input.plotId, input.plantingId);
    return {
      kind: input.kind,
      plotId: input.plotId,
      plantingId: input.plantingId,
      performedAt: new Date(input.date),
      durationMinutes: input.hours === null ? null : Math.round(input.hours * 60),
      people: input.people,
      hourCost: await this.hourCost(tx, who, input, before),
      waterLiters: input.cubicMeters === null ? null : Math.round(input.cubicMeters * 1000),
      quantity: input.quantity,
      quantityUnit: input.unit,
      quality: input.quality,
      destination: input.destination,
      notes: input.notes,
    };
  }
}
