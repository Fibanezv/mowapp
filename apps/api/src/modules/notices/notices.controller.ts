import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import {
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  type ActivityKind,
  can,
  hoursArePaid,
  type NoticeKind,
  type NoticesRead,
  noticesRead,
  type NoticeStep,
  type NoticeView,
} from '@mowapp/shared';
import { Anyone, type Identity, Who } from '../../common/access.js';
import { activityInclude, isoDate, live } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { SOLD } from '../sales/orders.js';
import { today } from '../stock/ledger.js';
import { UPDATES } from './updates.js';

type Notice = Omit<NoticeView, 'read'>;
/** De qué clase son y los que hay. */
type Batch = [NoticeKind[], Notice[]];

const DAY = 86_400_000;
/** Días que se avisa antes de que caduque un lote, que se recuerda una incidencia y que se ve lo completado. */
const EXPIRY = 30;
const INCIDENT = 14;
const DONE = 14;
/** Días en los que todavía se puede saber a dónde fue una cosecha. */
const RECENT = 60;
/** De lo anotado en el campo se mira el último año. */
const YEAR = 365;
/** De cada clase, los más recientes. */
const TOP = 50;

const day = (date: Date) => isoDate(date) as string;
const ago = (days: number) => new Date(today().getTime() - days * DAY);
const long = (date: Date) =>
  date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const short = (date: Date) =>
  date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const euros = (cents: number) =>
  (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const amount = (n: { toNumber(): number }, unit: string) =>
  `${n.toNumber().toLocaleString('es-ES', { maximumFractionDigits: 3, useGrouping: 'always' })} ${unit}`;
const unreachable = {
  AND: [{ OR: [{ phone: null }, { phone: '' }] }, { OR: [{ email: null }, { email: '' }] }],
};
/** Lo que ha entrado en el almacén. */
const stored = (rows: { delta: { toNumber(): number } }[]) =>
  rows.reduce((sum, m) => sum + Math.max(0, m.delta.toNumber()), 0);
/** Las claves en orden: la base de datos no guarda el que tenían. */
const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === 'object'
      ? Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, v]) => [key, sorted(v)])
      : value;
/** «Sin cultivo, sin superficie y sin dibujar en el mapa.» */
const phrase = (parts: string[]) => {
  const text = parts.join(', ').replace(/, ([^,]*)$/, ' y $1');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
};
const pending = (
  notice: Omit<Notice, 'state' | 'steps' | 'urgent' | 'details'> &
    Partial<Pick<Notice, 'urgent' | 'details'>>,
): Notice => ({
  urgent: false,
  details: [],
  ...notice,
  state: 'pending',
  steps: [],
});
const info = (notice: Parameters<typeof pending>[0]): Notice => ({ ...pending(notice), state: null });
/** Deja de salir porque ya es antiguo, no porque se haya resuelto. */
const old = (id: string, data: unknown) => {
  const span = { harvest: RECENT, price: YEAR }[kindOf(id) as string];
  return !!span && (data as Notice).date < day(ago(span));
};
const json = (n: Notice) => n as unknown as Prisma.InputJsonObject;
/** «task:…» de «task:…:2026-01-10»: el elemento, aunque cambie lo que le pasa. */
const subject = (id: string) => id.split(':', 2).join(':');
const kindOf = (id: string) => id.split(':', 1)[0] as NoticeKind;

/**
 * Los avisos salen de los datos de cada momento, y cada persona ve los de lo que puede consultar o resolver.
 * De los que piden hacer algo se guarda lo que decían: al resolverse siguen un tiempo como completados.
 */
@Controller('notices')
@Anyone()
export class NoticesController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async list(@Who() who: Identity): Promise<NoticeView[]> {
    const { userId, organizationId } = who;
    const own = { userId, organizationId };
    const [batches, states] = await Promise.all([
      this.batches(who),
      this.db.noticeState.findMany({ where: own }),
    ]);
    const notices = batches.flatMap(([, list]) => list);
    const current = new Map(notices.map((n) => [n.id, n]));
    const known = new Map(states.map((s) => [s.notice, s]));
    const subjects = new Set(notices.map((n) => subject(n.id)));
    // Si hay más de los que se leen, que uno falte no quiere decir que se haya resuelto.
    const whole = new Set(batches.flatMap(([kinds, list]) => (list.length < TOP ? kinds : [])));

    const now = new Date();
    const gone = states.filter((s) => !current.has(s.notice));
    const settled = gone.filter(
      (s) =>
        s.data &&
        (s.doneAt ? s.doneAt > ago(DONE) : !old(s.notice, s.data)) &&
        whole.has(kindOf(s.notice)) &&
        !subjects.has(subject(s.notice)),
    );
    // Lo que se ha borrado no se ha completado: su aviso se quita.
    const alive = await this.alive(settled.map((s) => s.notice));
    const kept = new Set(settled.filter((s) => alive.has(s.notice)));
    const solved = [...kept].filter((s) => !s.doneAt);
    const drop = gone.filter((s) => !kept.has(s)).map((s) => s.notice);
    const back = states.filter((s) => s.doneAt && current.has(s.notice)).map((s) => s.notice);
    const actions = notices.filter((n) => n.state);
    const fresh = actions.filter((n) => !known.has(n.id));
    const changed = actions.filter((n) => {
      const state = known.get(n.id);
      return state && JSON.stringify(sorted(state.data)) !== JSON.stringify(sorted(n));
    });
    if (solved.length || drop.length || back.length || fresh.length || changed.length)
      await this.db.write(async (tx) => {
        if (drop.length) await tx.noticeState.deleteMany({ where: { ...own, notice: { in: drop } } });
        if (solved.length)
          await tx.noticeState.updateMany({
            where: { ...own, notice: { in: solved.map((s) => s.notice) }, doneAt: null },
            data: { doneAt: now, readAt: now },
          });
        if (back.length)
          await tx.noticeState.updateMany({
            where: { ...own, notice: { in: back } },
            data: { doneAt: null, readAt: null },
          });
        if (fresh.length)
          await tx.noticeState.createMany({
            data: fresh.map((n) => ({ ...own, notice: n.id, data: json(n) })),
            skipDuplicates: true,
          });
        for (const n of changed)
          await tx.noticeState.updateMany({ where: { ...own, notice: n.id }, data: { data: json(n) } });
      });

    const done = [...kept].map(({ data, doneAt }): NoticeView => ({
      ...(data as unknown as Notice),
      date: day(doneAt ?? now),
      state: 'done',
      urgent: false,
      read: true,
    }));
    const reopened = new Set(back);
    return [
      ...notices.map((n) => ({ ...n, read: !reopened.has(n.id) && !!known.get(n.id)?.readAt })),
      ...done,
    ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  }

  @Post('read')
  @HttpCode(204)
  async mark(@Who() who: Identity, @Body(new ZodPipe(noticesRead)) { ids, read }: NoticesRead) {
    const { userId, organizationId } = who;
    const own = { userId, organizationId };
    const current = new Set((await this.batches(who)).flatMap(([, list]) => list.map((n) => n.id)));
    const known = ids.filter((id) => current.has(id));
    await this.db.write(async (tx) => {
      if (read)
        await tx.noticeState.createMany({
          data: known.map((notice) => ({ ...own, notice })),
          skipDuplicates: true,
        });
      await tx.noticeState.updateMany({
        where: { ...own, notice: { in: known } },
        data: { readAt: read ? new Date() : null },
      });
    });
    // Leer un aviso no cambia nada de la empresa: no va al registro de cambios.
    who.audited = true;
  }

  /** De los avisos dados, los de elementos que siguen existiendo. */
  private async alive(notices: string[]): Promise<Set<string>> {
    const idsOf = (...kinds: NoticeKind[]) =>
      notices.filter((n) => kinds.includes(kindOf(n))).map((n) => n.split(':')[1]!);
    const find = (
      kinds: NoticeKind[],
      read: (where: { id: { in: string[] } }) => Promise<{ id: string }[]>,
    ) => {
      const ids = idsOf(...kinds);
      return ids.length ? read({ id: { in: ids } }) : [];
    };
    const select = { id: true };
    const rows = await Promise.all([
      find(['task'], (where) => this.db.task.findMany({ where, select })),
      find(['plot', 'harvest', 'price'], (where) => this.db.plot.findMany({ where, select })),
      find(['planting'], (where) => this.db.planting.findMany({ where, select })),
      find(['campaign'], (where) => this.db.campaign.findMany({ where, select })),
      find(['item', 'stock'], (where) => this.db.inventoryItem.findMany({ where, select })),
      find(['expiry'], (where) => this.db.lot.findMany({ where, select })),
      find(['payment', 'order'], (where) => this.db.salesOrder.findMany({ where, select })),
      find(['customer'], (where) => this.db.customer.findMany({ where, select })),
      find(['purchase'], (where) => this.db.purchase.findMany({ where, select })),
      find(['supplier'], (where) => this.db.supplier.findMany({ where, select })),
    ]);
    const ids = new Set(['empresa', ...rows.flat().map((r) => r.id)]);
    return new Set(notices.filter((n) => ids.has(n.split(':')[1]!)));
  }

  private batches(who: Identity): Promise<Batch[]> {
    const { role } = who;
    const batch = async (allowed: boolean, kinds: NoticeKind[], read: () => Promise<Notice[]>) =>
      allowed ? ([kinds, await read()] satisfies Batch) : null;
    return Promise.all([
      batch(true, ['task'], () => this.tasks(who)),
      batch(can(role, 'field.edit'), ['plot'], () => this.plots(who)),
      batch(can(role, 'field.edit'), ['planting'], () => this.plantings(who)),
      batch(can(role, 'field.edit'), ['crop'], () => this.crops(who)),
      batch(can(role, 'field.edit'), ['campaign'], () => this.campaigns(who)),
      batch(can(role, 'activities.manage'), ['harvest'], () => this.harvests(who)),
      batch(can(role, 'activities.register'), ['incident'], () => this.incidents(who)),
      batch(can(role, 'stock.manage'), ['stock'], () => this.stock(who)),
      batch(can(role, 'stock.manage'), ['expiry'], () => this.expiries(who)),
      batch(can(role, 'stock.manage'), ['item'], () => this.items(who)),
      batch(can(role, 'stock.manage'), ['lot'], () => this.lots(who)),
      batch(can(role, 'sales.view'), ['payment'], () => this.payments(who)),
      batch(can(role, 'sales.manage'), ['order'], () => this.orders(who)),
      batch(can(role, 'sales.manage'), ['customer'], () => this.customers(who)),
      batch(can(role, 'costs.manage'), ['price'], () => this.prices(who)),
      batch(can(role, 'costs.manage'), ['purchase'], () => this.purchases(who)),
      batch(can(role, 'costs.manage'), ['supplier'], () => this.suppliers(who)),
      batch(can(role, 'team.manage'), ['member'], () => this.members(who)),
      batch(true, ['welcome', 'update'], () => this.system(who)),
    ]).then((all) => all.filter((b) => b !== null));
  }

  /** Atrasadas: quien organiza el trabajo ve todas y los demás, las suyas. */
  private async tasks({ userId, organizationId, role }: Identity) {
    const rows = await this.db.task.findMany({
      where: {
        organizationId,
        status: { not: 'done' },
        dueAt: { lt: today() },
        ...(!can(role, 'tasks.manage') && { assigneeId: userId }),
      },
      select: {
        id: true,
        title: true,
        priority: true,
        dueAt: true,
        plot: { select: { name: true } },
        assignee: { select: { name: true } },
      },
      orderBy: { dueAt: 'desc' },
      take: TOP,
    });
    return rows.map((t) =>
      pending({
        // Con otra fecha es un aviso nuevo.
        id: `task:${t.id}:${day(t.dueAt!)}`,
        section: 'agenda',
        kind: 'task',
        title: t.title,
        text: `Tarea atrasada. ${[t.plot?.name ?? 'Toda la empresa', t.assignee?.name ?? 'sin asignar'].join(', ')}.`,
        date: day(t.dueAt!),
        links: [
          { label: 'Abrir la tarea', to: `/agenda?vista=semana&dia=${day(t.dueAt!)}&editar=tarea:${t.id}` },
          { label: 'Ver en la agenda', to: `/agenda?vista=semana&dia=${day(t.dueAt!)}` },
        ],
        urgent: t.priority === 'high',
      }),
    );
  }

  /** A las que les falta algo que se usa en los planos y en las cuentas. */
  private async plots({ organizationId }: Identity) {
    const active = { some: { status: 'active' } };
    const rows = await this.db.plot.findMany({
      where: {
        organizationId,
        archivedAt: null,
        OR: [{ plantings: { none: active.some } }, { centroidLat: null }, { areaHa: null }],
      },
      select: {
        id: true,
        name: true,
        centroidLat: true,
        areaHa: true,
        createdAt: true,
        farm: { select: { name: true } },
        plantings: { where: active.some, select: { id: true }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((p) => {
      const page = `/campo/parcelas/${p.id}`;
      const [crop, drawn] = [!!p.plantings.length, !!p.centroidLat];
      return pending({
        id: `plot:${p.id}`,
        section: 'campo',
        kind: 'plot',
        title: `Faltan datos en la parcela ${p.name}`,
        text: [
          phrase([
            ...(crop ? [] : ['sin cultivo']),
            ...(drawn ? [] : ['sin dibujar en el mapa']),
            ...(p.areaHa ? [] : ['sin superficie']),
          ]),
          ...(p.farm ? [`Está en ${p.farm.name}.`] : []),
        ].join(' '),
        date: day(p.createdAt),
        links: [
          ...(crop
            ? []
            : [{ label: 'Añadir su cultivo', to: `${page}/cultivos?editar=siembra-nueva:${p.id}` }]),
          ...(drawn ? [] : [{ label: 'Dibujarla', to: `${page}/editar` }]),
          ...(drawn && !p.areaHa ? [{ label: 'Poner la superficie', to: `${page}/editar` }] : []),
        ],
      });
    });
  }

  private async plantings({ organizationId }: Identity) {
    const rows = await this.db.planting.findMany({
      where: {
        organizationId,
        plot: { archivedAt: null },
        OR: [
          { status: 'planned', plantedAt: { lt: today() } },
          { status: 'active', campaign: { closedAt: { not: null } } },
          { status: { not: 'finished' }, campaignId: null, crop: { permanent: false } },
        ],
      },
      include: { plot: true, crop: true, campaign: true },
      orderBy: { plantedAt: 'desc' },
      take: TOP,
    });
    return rows.map((p) => {
      const page = `/campo/parcelas/${p.plotId}/cultivos`;
      const what = `${p.crop.name} en ${p.plot.name}`;
      const locked = !!p.campaign?.closedAt;
      const late = p.status === 'planned' && !!p.plantedAt && p.plantedAt < today();
      return pending({
        id: `planting:${p.id}`,
        section: 'campo',
        kind: 'planting',
        title: locked
          ? `${what} sigue en curso`
          : late
            ? `Siembra pendiente: ${what}`
            : `${what} no tiene campaña`,
        text: locked
          ? `Su campaña, ${p.campaign!.name}, ya está cerrada. Para terminarlo hay que reabrirla.`
          : late
            ? `Estaba prevista para el ${long(p.plantedAt!)}. Ponla en curso o cambia la fecha.`
            : 'No sale en las cifras de ninguna campaña.',
        date: day(p.plantedAt ?? p.plot.createdAt),
        links: locked
          ? [{ label: 'Ver la campaña', to: `/campo/campanas/${p.campaignId}` }]
          : [{ label: 'Editar la siembra', to: `${page}?editar=siembra:${p.id}` }],
        urgent: false,
      });
    });
  }

  /** Los que no están en ninguna parcela: no hay nada que corregir, solo se cuenta. */
  private async crops({ userId, organizationId }: Identity) {
    const [rows, member] = await Promise.all([
      this.db.crop.findMany({
        where: { organizationId, archivedAt: null, plantings: { none: { status: { not: 'finished' } } } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
        take: TOP,
      }),
      this.db.membership.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId, userId } },
        select: { createdAt: true },
      }),
    ]);
    return rows.map((c) =>
      info({
        id: `crop:${c.id}`,
        section: 'campo',
        kind: 'crop',
        title: `${c.name} no está en ninguna parcela`,
        text: 'Añádelo a una parcela o archívalo si ya no lo usas.',
        date: day(member.createdAt),
        links: [{ label: 'Ver el cultivo', to: `/campo/cultivos/${c.id}/parcelas` }],
      }),
    );
  }

  private async campaigns({ organizationId }: Identity) {
    const rows = await this.db.campaign.findMany({
      where: {
        organizationId,
        closedAt: null,
        OR: [{ endDate: { lt: today() } }, { startDate: null, endDate: null }],
      },
      orderBy: { endDate: 'desc' },
      take: TOP,
    });
    return rows.map((c) =>
      pending({
        id: `campaign:${c.id}`,
        section: 'campo',
        kind: 'campaign',
        title: c.endDate ? `${c.name} ha terminado y sigue abierta` : `${c.name} no tiene fechas`,
        text: c.endDate
          ? `Terminó el ${long(c.endDate)}. Al cerrarla, sus datos ya no cambian.`
          : 'Sin fechas no se pueden calcular sus cifras.',
        date: day(c.endDate ?? today()),
        links: [
          ...(c.endDate ? [{ label: 'Ver la campaña', to: `/campo/campanas/${c.id}` }] : []),
          { label: 'Editar las fechas', to: `/campo/campanas/${c.id}?editar=campana:${c.id}` },
        ],
      }),
    );
  }

  /** Por parcela, lo recogido hace poco que no ha entrado en el almacén ni tiene otro destino anotado. */
  private async harvests({ organizationId }: Identity) {
    const rows = await this.db.activity.findMany({
      where: {
        organizationId,
        kind: 'cosecha',
        performedAt: { gte: ago(RECENT) },
        quantity: { gt: 0 },
        OR: [{ destination: null }, { destination: '' }],
      },
      include: activityInclude,
      orderBy: { performedAt: 'desc' },
      take: 500,
    });
    const plots = new Map<string, { a: (typeof rows)[number]; lost: string }[]>();
    for (const a of rows) {
      const lost = +(a.quantity!.toNumber() - stored(a.movements)).toFixed(3);
      if (lost <= 0) continue;
      const own = plots.get(a.plotId) ?? [];
      plots.set(a.plotId, [...own, { a, lost: amount({ toNumber: () => lost }, a.quantityUnit ?? 'kg') }]);
    }
    return [...plots].map(([plotId, list]) => {
      const { plot, performedAt } = list[0]!.a;
      const page = `/campo/cosechas/detalle?plotId=${plotId}`;
      return pending({
        id: `harvest:${plotId}`,
        section: 'campo',
        kind: 'harvest',
        title:
          list.length === 1
            ? `Una cosecha sin destino en ${plot.name}`
            : `${list.length} cosechas sin destino en ${plot.name}`,
        text: 'No han entrado en el almacén ni tienen anotado a dónde fueron.',
        date: day(performedAt),
        links: [{ label: 'Ver las cosechas', to: page }],
        details: list.map(({ a, lost }) => ({
          label: `${short(a.performedAt)}, ${[a.planting?.crop.name, lost].filter(Boolean).join(', ')}`,
          to: `${page}&editar=labor:${a.id}`,
        })),
      });
    });
  }

  /** Artículos a los que les falta algo para avisar o para sumar su coste. */
  private async items({ organizationId }: Identity) {
    const rows = await this.db.inventoryItem.findMany({
      where: {
        organizationId,
        archivedAt: null,
        OR: [
          { category: 'cosecha', cropId: null },
          { category: 'material', minQuantity: 0 },
          {
            category: { not: 'cosecha' },
            unitCost: null,
            movements: { some: { ...live, delta: { lt: 0 }, performedAt: { gte: ago(YEAR) } } },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        category: true,
        cropId: true,
        minQuantity: true,
        unitCost: true,
        createdAt: true,
        movements: { where: { ...live, delta: { lt: 0 } }, select: { id: true }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((i) => {
      const missing = [
        ...(i.category === 'cosecha' && !i.cropId ? ['sin cultivo no se propone al cosechar'] : []),
        ...(i.category === 'material' && i.minQuantity.isZero()
          ? ['sin mínimo no avisa cuando se acaba']
          : []),
        ...(i.category !== 'cosecha' && !i.unitCost && i.movements.length
          ? ['sin coste no suma lo que se gasta']
          : []),
      ];
      return pending({
        id: `item:${i.id}`,
        section: 'almacen',
        kind: 'item',
        title: `Faltan datos en ${i.name}`,
        text: phrase(missing),
        date: day(i.createdAt),
        links: [{ label: 'Completar los datos', to: `/almacen/articulos/${i.id}?editar=articulo:${i.id}` }],
      });
    });
  }

  /** Producto propio con existencias que no se sabe de qué cosecha viene. */
  private async lots({ organizationId }: Identity) {
    const rows = await this.db.lot.findMany({
      where: {
        organizationId,
        quantity: { gt: 0 },
        item: { category: 'cosecha' },
        movements: { none: { ...live, sourceActivityId: { not: null } } },
      },
      select: { id: true, code: true, createdAt: true, item: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((l) =>
      info({
        id: `lot:${l.id}`,
        section: 'almacen',
        kind: 'lot',
        title: `El lote ${l.code} no viene de una cosecha`,
        text: `${l.item.name}. Entró a mano, así que no se sabe de qué parcela es.`,
        date: day(l.createdAt),
        links: [{ label: 'Ver el lote', to: `/almacen/lotes/${l.id}` }],
      }),
    );
  }

  private async orders({ organizationId }: Identity) {
    const rows = await this.db.salesOrder.findMany({
      where: { organizationId, status: 'confirmed' },
      select: { id: true, number: true, date: true, totalCents: true, customer: { select: { name: true } } },
      orderBy: { date: 'desc' },
      take: TOP,
    });
    return rows.map((o) =>
      pending({
        id: `order:${o.id}`,
        section: 'ventas',
        kind: 'order',
        title: `Pedido ${o.number} por entregar`,
        text: `${o.customer.name}, ${euros(o.totalCents)}. Es del ${long(o.date)}.`,
        date: day(o.date),
        links: [{ label: 'Ver el pedido', to: `/ventas/pedidos/${o.id}` }],
      }),
    );
  }

  private async customers({ organizationId }: Identity) {
    const rows = await this.db.customer.findMany({
      where: { organizationId, archivedAt: null, ...unreachable },
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((c) =>
      pending({
        id: `customer:${c.id}`,
        section: 'ventas',
        kind: 'customer',
        title: `Falta el contacto de ${c.name}`,
        text: 'No tiene teléfono ni correo.',
        date: day(c.createdAt),
        links: [{ label: 'Añadir el contacto', to: `/clientes/${c.id}?editar=cliente:${c.id}` }],
      }),
    );
  }

  private async suppliers({ organizationId }: Identity) {
    const rows = await this.db.supplier.findMany({
      where: { organizationId, archivedAt: null, ...unreachable },
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((s) =>
      pending({
        id: `supplier:${s.id}`,
        section: 'costes',
        kind: 'supplier',
        title: `Falta el contacto de ${s.name}`,
        text: 'No tiene teléfono ni correo.',
        date: day(s.createdAt),
        links: [{ label: 'Añadir el contacto', to: `/proveedores/${s.id}?editar=proveedor:${s.id}` }],
      }),
    );
  }

  private async purchases({ organizationId }: Identity) {
    const rows = await this.db.purchase.findMany({
      where: { organizationId, status: 'pending' },
      select: { id: true, date: true, totalCents: true, supplier: { select: { name: true } } },
      orderBy: { date: 'desc' },
      take: TOP,
    });
    return rows.map((p) =>
      pending({
        id: `purchase:${p.id}`,
        section: 'costes',
        kind: 'purchase',
        title: `Compra a ${p.supplier.name} por recibir`,
        text: `${euros(p.totalCents)}, del ${long(p.date)}. Al recibirla entra en el almacén.`,
        date: day(p.date),
        links: [{ label: 'Ver la compra', to: `/costes/compras/${p.id}` }],
      }),
    );
  }

  /** Horas que no suman su coste. Si la empresa no tiene precio, un solo aviso: vale para todas. */
  private async prices({ organizationId, role }: Identity) {
    const [organization, rows] = await Promise.all([
      this.db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { hourCost: true, createdAt: true },
      }),
      this.db.activity.findMany({
        where: {
          organizationId,
          hourCost: null,
          kind: { in: ACTIVITY_KINDS.filter(hoursArePaid) },
          durationMinutes: { gt: 0 },
          performedAt: { gte: ago(YEAR) },
        },
        select: {
          id: true,
          kind: true,
          plotId: true,
          performedAt: true,
          plot: { select: { name: true } },
        },
        orderBy: { performedAt: 'desc' },
        take: TOP,
      }),
    ]);
    if (!rows.length) return [];
    if (organization.hourCost === null) {
      const plots = [...new Set(rows.map((a) => a.plot.name))];
      return [
        pending({
          id: 'price:empresa',
          section: 'costes',
          kind: 'price',
          title: 'Falta el precio de la hora de trabajo',
          text: `Hay ${rows.length === TOP ? `${TOP} labores o más` : rows.length === 1 ? 'una labor' : `${rows.length} labores`} sin coste en ${plots.slice(0, 5).join(', ')}${plots.length > 5 ? ` y ${plots.length - 5} parcelas más` : ''}.`,
          date: day(organization.createdAt),
          links: can(role, 'organization.edit')
            ? [{ label: 'Poner el precio', to: '/empresa/datos' }]
            : [{ label: 'Ver las labores', to: '/campo/labores/detalle' }],
        }),
      ];
    }
    const plots = new Map<string, typeof rows>();
    for (const a of rows) plots.set(a.plotId, [...(plots.get(a.plotId) ?? []), a]);
    return [...plots].map(([plotId, list]) => {
      const page = `/campo/labores/detalle?plotId=${plotId}`;
      return pending({
        id: `price:${plotId}`,
        section: 'costes',
        kind: 'price',
        title:
          list.length === 1
            ? `Una labor sin coste en ${list[0]!.plot.name}`
            : `${list.length} labores sin coste en ${list[0]!.plot.name}`,
        text: 'Sus horas no tienen precio y no suman en los costes.',
        date: day(list[0]!.performedAt),
        links: [{ label: 'Ver las labores', to: page }],
        details: list.map((a) => ({
          label: `${short(a.performedAt)}, ${ACTIVITY_LABELS[a.kind as ActivityKind].toLowerCase()}`,
          to: `${page}&editar=labor:${a.id}`,
        })),
      });
    });
  }

  /** Quien no ha entrado todavía con su propia contraseña. */
  private async members({ organizationId }: Identity) {
    const rows = await this.db.membership.findMany({
      where: { organizationId, active: true, user: { forcePasswordChange: true } },
      select: { id: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: TOP,
    });
    return rows.map((m) =>
      info({
        id: `member:${m.id}`,
        section: 'equipo',
        kind: 'member',
        title: `${m.user.name} no ha cambiado su contraseña`,
        text: 'Todavía usa la temporal. Se le pide cambiarla la primera vez que entra.',
        date: day(m.createdAt),
        links: [{ label: 'Ver su ficha', to: `/equipo/${m.id}` }],
      }),
    );
  }

  private async stock({ organizationId }: Identity) {
    const rows = await this.db.inventoryItem.findMany({
      where: {
        organizationId,
        archivedAt: null,
        quantity: { lt: this.db.inventoryItem.fields.minQuantity },
      },
      select: {
        id: true,
        name: true,
        unit: true,
        quantity: true,
        minQuantity: true,
        createdAt: true,
        movements: {
          select: { id: true, performedAt: true },
          orderBy: [{ performedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
      take: TOP,
    });
    return rows.map((i) => {
      const last = i.movements[0];
      return pending({
        // Si se gasta más, vuelve a avisar.
        id: `stock:${i.id}:${last?.id ?? ''}`,
        section: 'almacen',
        kind: 'stock',
        title: `Queda poco de ${i.name}`,
        text: `${i.quantity.isZero() ? 'No queda nada' : `Quedan ${amount(i.quantity, i.unit)}`} y el mínimo es ${amount(i.minQuantity, i.unit)}.`,
        date: day(last?.performedAt ?? i.createdAt),
        links: [
          { label: 'Ver el artículo', to: `/almacen/articulos/${i.id}` },
          { label: 'Cambiar el mínimo', to: `/almacen/articulos/${i.id}?editar=articulo:${i.id}` },
        ],
        urgent: i.quantity.isZero(),
      });
    });
  }

  private async expiries({ organizationId }: Identity) {
    const now = today();
    const rows = await this.db.lot.findMany({
      where: {
        organizationId,
        quantity: { gt: 0 },
        expiresAt: { lte: new Date(now.getTime() + EXPIRY * DAY) },
      },
      select: {
        id: true,
        code: true,
        quantity: true,
        expiresAt: true,
        item: { select: { name: true, unit: true } },
      },
      orderBy: { expiresAt: 'desc' },
      take: TOP,
    });
    return rows.map((l) => {
      const at = l.expiresAt!;
      const past = at < now;
      return pending({
        // Avisa al acercarse la fecha y otra vez al pasar.
        id: `expiry:${l.id}:${day(at)}:${past ? 'past' : 'soon'}`,
        section: 'almacen',
        kind: 'expiry',
        title: `${past ? 'Ha caducado' : 'Caduca pronto'} el lote ${l.code}`,
        text: `${l.item.name}, ${amount(l.quantity, l.item.unit)}. ${past ? 'Caducó' : 'Caduca'} el ${long(at)}.`,
        date: day(past ? at : new Date(at.getTime() - EXPIRY * DAY)),
        links: [{ label: 'Ver el lote', to: `/almacen/lotes/${l.id}` }],
        urgent: past,
      });
    });
  }

  private async payments({ organizationId }: Identity) {
    const rows = await this.db.salesOrder.findMany({
      where: {
        organizationId,
        status: { in: SOLD },
        dueAt: { lt: today() },
        totalCents: { gt: this.db.salesOrder.fields.paidCents },
      },
      select: {
        id: true,
        number: true,
        dueAt: true,
        totalCents: true,
        paidCents: true,
        customer: { select: { name: true } },
      },
      orderBy: { dueAt: 'desc' },
      take: TOP,
    });
    return rows.map((o) =>
      pending({
        id: `payment:${o.id}:${day(o.dueAt!)}`,
        section: 'ventas',
        kind: 'payment',
        title: `Cobro vencido de ${o.customer.name}`,
        text: `Faltan ${euros(o.totalCents - o.paidCents)} del pedido ${o.number}. Venció el ${long(o.dueAt!)}.`,
        date: day(o.dueAt!),
        links: [{ label: 'Ver el pedido', to: `/ventas/pedidos/${o.id}` }],
        urgent: true,
      }),
    );
  }

  /** Las que han anotado los demás. */
  private async incidents({ userId, organizationId }: Identity) {
    const rows = await this.db.activity.findMany({
      where: {
        organizationId,
        kind: 'incidencia',
        performedAt: { gte: new Date(today().getTime() - INCIDENT * DAY) },
        OR: [{ createdById: null }, { createdById: { not: userId } }],
      },
      select: {
        id: true,
        notes: true,
        performedAt: true,
        plotId: true,
        plot: { select: { name: true } },
        createdBy: { select: { name: true } },
      },
      orderBy: { performedAt: 'desc' },
      take: TOP,
    });
    return rows.map((a) =>
      info({
        id: `incident:${a.id}`,
        section: 'campo',
        kind: 'incident',
        title: `Incidencia en ${a.plot.name}`,
        text: [a.notes, a.createdBy && `La anotó ${a.createdBy.name}`]
          .filter(Boolean)
          .map((part) => `${String(part).replace(/\.$/, '')}.`)
          .join(' '),
        date: day(a.performedAt),
        links: [
          { label: 'Ver las incidencias', to: `/campo/labores/detalle?kind=incidencia&plotId=${a.plotId}` },
        ],
      }),
    );
  }

  private async system(who: Identity): Promise<Notice[]> {
    const { userId, organizationId } = who;
    const [member, steps] = await Promise.all([
      this.db.membership.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId, userId } },
        select: { createdAt: true, organization: { select: { name: true } } },
      }),
      this.steps(who),
    ]);
    const since = day(member.createdAt);
    return [
      {
        id: 'system:welcome',
        section: 'mowapp',
        kind: 'welcome',
        state: null,
        title: 'Primeros pasos en Mowapp',
        text: steps.length
          ? `Ya puedes trabajar con ${member.organization.name}. Esto es lo básico para empezar; cada paso se marca solo al hacerlo.`
          : `Ya puedes consultar ${member.organization.name}. Tu acceso es de lectura.`,
        date: since,
        links: [],
        details: [],
        urgent: false,
        steps,
      },
      ...UPDATES.filter((u) => u.date >= since).map((u): Notice => ({
        id: `system:update:${u.id}`,
        section: 'mowapp',
        kind: 'update',
        state: null,
        title: u.title,
        text: u.text,
        date: u.date,
        links: u.link ? [{ label: 'Ver la novedad', to: u.link }] : [],
        details: [],
        urgent: false,
        steps: [],
      })),
    ];
  }

  /** Lo que cada puesto puede dejar preparado. */
  private async steps({ userId, organizationId, role }: Identity): Promise<NoticeStep[]> {
    const where = { organizationId };
    const ask = async (
      allowed: boolean,
      title: string,
      link: string,
      done: () => Promise<boolean>,
    ): Promise<NoticeStep[]> => (allowed ? [{ title, link, done: await done() }] : []);
    const some = async (row: Promise<object | null>) => !!(await row);
    const select = { id: true } as const;
    const organization = () => this.db.organization.findUniqueOrThrow({ where: { id: organizationId } });
    const edits = can(role, 'organization.edit');
    const field = can(role, 'field.edit');
    const works = can(role, 'activities.register');
    const steps = await Promise.all([
      ask(edits, 'Completa los datos de la empresa', '/empresa/datos', async () => {
        const o = await organization();
        return !!(o.taxId && o.phone && o.address);
      }),
      ask(
        field,
        'Crea tu finca',
        '/campo/fincas',
        async () =>
          (await some(this.db.farm.findFirst({ where, select }))) ||
          (await some(this.db.plot.findFirst({ where, select }))),
      ),
      ask(field, 'Dibuja tus parcelas', '/campo/parcelas', () =>
        some(this.db.plot.findFirst({ where, select })),
      ),
      ask(field, 'Indica qué cultivas en cada una', '/campo/cultivos', () =>
        some(this.db.planting.findFirst({ where, select })),
      ),
      ask(can(role, 'stock.manage'), 'Da de alta lo que tienes en el almacén', '/almacen', () =>
        some(this.db.inventoryItem.findFirst({ where, select })),
      ),
      ask(edits, 'Anota lo que cuesta una hora de trabajo', '/empresa/datos', async () => {
        return (await organization()).hourCost !== null;
      }),
      ask(can(role, 'team.manage'), 'Da acceso a tu equipo', '/equipo', async () => {
        return (await this.db.membership.count({ where: { ...where, active: true } })) > 1;
      }),
      ask(works, 'Anota tu primera labor', '/campo/labores', () =>
        some(this.db.activity.findFirst({ where: { ...where, createdById: userId }, select })),
      ),
      ask(can(role, 'sales.manage') && !works, 'Anota tu primer pedido', '/ventas', () =>
        some(this.db.salesOrder.findFirst({ where: { ...where, createdById: userId }, select })),
      ),
    ]);
    return steps.flat();
  }
}
