import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { can, type NoticesRead, noticesRead, type NoticeStep, type NoticeView } from '@mowapp/shared';
import { Anyone, type Identity, Who } from '../../common/access.js';
import { isoDate } from '../../common/mappers.js';
import { PrismaService } from '../../common/prisma.service.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { SOLD } from '../sales/orders.js';
import { today } from '../stock/ledger.js';
import { UPDATES } from './updates.js';

type Notice = Omit<NoticeView, 'read'>;

const DAY = 86_400_000;
/** Días que se avisa antes de que caduque un lote y que se recuerda una incidencia. */
const EXPIRY = 30;
const INCIDENT = 14;
/** De cada clase, los más recientes. */
const TOP = 50;

const day = (date: Date) => isoDate(date) as string;
const long = (date: Date) =>
  date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const euros = (cents: number) =>
  (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const amount = (n: { toNumber(): number }, unit: string) =>
  `${n.toNumber().toLocaleString('es-ES', { maximumFractionDigits: 3, useGrouping: 'always' })} ${unit}`;
const daily = (notice: Omit<Notice, 'source' | 'steps'>): Notice => ({
  ...notice,
  source: 'daily',
  steps: [],
});

/**
 * Los avisos salen de los datos de cada momento: al resolver lo que los causa desaparecen solos.
 * Solo se guarda cuáles ha leído cada persona, y cada una ve los de lo que puede consultar o resolver.
 */
@Controller('notices')
@Anyone()
export class NoticesController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async list(@Who() who: Identity): Promise<NoticeView[]> {
    const { userId, organizationId } = who;
    const [notices, reads] = await Promise.all([
      this.current(who),
      this.db.noticeRead.findMany({ where: { userId, organizationId }, select: { notice: true } }),
    ]);
    const read = new Set(reads.map((r) => r.notice));
    return notices.map((n) => ({ ...n, read: read.has(n.id) }));
  }

  @Post('read')
  @HttpCode(204)
  async mark(@Who() who: Identity, @Body(new ZodPipe(noticesRead)) { ids, read }: NoticesRead) {
    const { userId, organizationId } = who;
    const current = (await this.current(who)).map((n) => n.id);
    const known = ids.filter((id) => current.includes(id));
    await this.db.write(async (tx) => {
      // De paso se olvidan los que ya no existen.
      await tx.noticeRead.deleteMany({
        where: {
          userId,
          organizationId,
          OR: [{ notice: { notIn: current } }, ...(read ? [] : [{ notice: { in: known } }])],
        },
      });
      if (read)
        await tx.noticeRead.createMany({
          data: known.map((notice) => ({ userId, organizationId, notice })),
          skipDuplicates: true,
        });
    });
    // Leer un aviso no cambia nada de la empresa: no va al registro de cambios.
    who.audited = true;
  }

  private async current(who: Identity): Promise<Notice[]> {
    const parts = await Promise.all([
      this.tasks(who),
      can(who.role, 'stock.manage') ? this.stock(who) : [],
      can(who.role, 'stock.manage') ? this.expiries(who) : [],
      can(who.role, 'sales.view') ? this.payments(who) : [],
      can(who.role, 'activities.register') ? this.incidents(who) : [],
      this.system(who),
    ]);
    return parts.flat().sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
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
      daily({
        // Con otra fecha es un aviso nuevo.
        id: `task:${t.id}:${day(t.dueAt!)}`,
        kind: 'task',
        title: t.title,
        text: `Tarea atrasada. ${[t.plot?.name ?? 'Toda la empresa', t.assignee?.name ?? 'sin asignar'].join(', ')}.`,
        date: day(t.dueAt!),
        link: `/agenda?vista=semana&dia=${day(t.dueAt!)}`,
        action: 'Ver en la agenda',
        urgent: t.priority === 'high',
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
      return daily({
        // Si se gasta más, vuelve a avisar.
        id: `stock:${i.id}:${last?.id ?? ''}`,
        kind: 'stock',
        title: `Queda poco de ${i.name}`,
        text: `${i.quantity.isZero() ? 'No queda nada' : `Quedan ${amount(i.quantity, i.unit)}`} y el mínimo es ${amount(i.minQuantity, i.unit)}.`,
        date: day(last?.performedAt ?? i.createdAt),
        link: `/almacen/articulos/${i.id}`,
        action: 'Ver el artículo',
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
      return daily({
        // Avisa al acercarse la fecha y otra vez al pasar.
        id: `expiry:${l.id}:${day(at)}:${past ? 'past' : 'soon'}`,
        kind: 'expiry',
        title: `${past ? 'Ha caducado' : 'Caduca pronto'} el lote ${l.code}`,
        text: `${l.item.name}, ${amount(l.quantity, l.item.unit)}. ${past ? 'Caducó' : 'Caduca'} el ${long(at)}.`,
        date: day(past ? at : new Date(at.getTime() - EXPIRY * DAY)),
        link: `/almacen/lotes/${l.id}`,
        action: 'Ver el lote',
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
      daily({
        id: `payment:${o.id}:${day(o.dueAt!)}`,
        kind: 'payment',
        title: `Cobro vencido de ${o.customer.name}`,
        text: `Faltan ${euros(o.totalCents - o.paidCents)} del pedido ${o.number}. Venció el ${long(o.dueAt!)}.`,
        date: day(o.dueAt!),
        link: `/ventas/pedidos/${o.id}`,
        action: 'Ver el pedido',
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
      daily({
        id: `incident:${a.id}`,
        kind: 'incident',
        title: `Incidencia en ${a.plot.name}`,
        text: [a.notes, a.createdBy && `La anotó ${a.createdBy.name}`]
          .filter(Boolean)
          .map((part) => `${String(part).replace(/\.$/, '')}.`)
          .join(' '),
        date: day(a.performedAt),
        link: `/labores/detalle?kind=incidencia&plotId=${a.plotId}`,
        action: 'Ver las incidencias',
        urgent: false,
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
        source: 'system',
        kind: 'welcome',
        title: 'Primeros pasos en Mowapp',
        text: steps.length
          ? `Ya puedes trabajar con ${member.organization.name}. Esto es lo básico para empezar; cada paso se marca solo al hacerlo.`
          : `Ya puedes consultar ${member.organization.name}. Tu acceso es de lectura.`,
        date: since,
        link: null,
        action: null,
        urgent: false,
        steps,
      },
      ...UPDATES.filter((u) => u.date >= since).map((u): Notice => ({
        id: `system:update:${u.id}`,
        source: 'system',
        kind: 'update',
        title: u.title,
        text: u.text,
        date: u.date,
        link: u.link,
        action: u.link && 'Ver la novedad',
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
      ask(works, 'Anota tu primera labor', '/labores', () =>
        some(this.db.activity.findFirst({ where: { ...where, createdById: userId }, select })),
      ),
      ask(can(role, 'sales.manage') && !works, 'Anota tu primer pedido', '/ventas', () =>
        some(this.db.salesOrder.findFirst({ where: { ...where, createdById: userId }, select })),
      ),
    ]);
    return steps.flat();
  }
}
