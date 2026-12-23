import { Controller, HttpCode, Inject, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { OrderDetail } from '@mowapp/shared';
import { Allow, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import { orderDetail } from '../../common/mappers.js';
import { mustExist } from '../../common/owned.js';
import { lockItems, reverse } from '../stock/ledger.js';
import { lockOrder, readOrder, refuse } from './orders.js';

/** Los cobros y las devoluciones no se borran: se anulan y quedan en el historial del pedido. */
@Controller()
export class CancellationsController {
  constructor(@Inject(Audit) private readonly audit: Audit) {}

  @Allow('sales.manage')
  @Post('payments/:id/cancel')
  @HttpCode(200)
  async payment(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<OrderDetail> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'payment.cancel', id, async (tx) => {
      const { orderId } = mustExist(await tx.paymentRecord.findFirst({ where: { id, organizationId } }));
      const order = await lockOrder(tx, who, orderId);
      // Se vuelve a leer con el pedido bloqueado: puede que otra persona lo acabe de anular.
      const before = await tx.paymentRecord.findUniqueOrThrow({ where: { id } });
      if (before.cancelledAt) throw refuse('Ya está anulado');
      const paidCents = order.paidCents - before.amountCents;
      if (paidCents < 0) throw refuse('Se ha devuelto dinero de este cobro. Anula antes ese reembolso.');
      await tx.paymentRecord.update({ where: { id }, data: { cancelledAt: new Date() } });
      await tx.salesOrder.update({ where: { id: orderId }, data: { paidCents } });
      return readOrder(tx, orderId);
    });
    return orderDetail(row);
  }

  @Allow('sales.manage')
  @Post('returns/:id/cancel')
  @HttpCode(200)
  async giveBack(@Who() who: Identity, @Param('id', new ParseUUIDPipe()) id: string): Promise<OrderDetail> {
    const { organizationId } = who;
    const row = await this.audit.run(who, 'return.cancel', id, async (tx) => {
      const { orderId } = mustExist(await tx.orderReturn.findFirst({ where: { id, organizationId } }));
      await lockOrder(tx, who, orderId);
      const before = await tx.orderReturn.findUniqueOrThrow({
        where: { id },
        include: { lines: { include: { movement: { include: { item: true } } } } },
      });
      if (before.cancelledAt) throw refuse('Ya está anulada');
      const moves = before.lines.flatMap((l) => l.movement ?? []);
      await lockItems(
        tx,
        organizationId,
        moves.map((m) => m.itemId),
      );
      for (const m of moves) await reverse(tx, who, m);
      const total = before.lines.reduce((sum, l) => sum + l.amountCents, 0);
      await tx.orderReturn.update({ where: { id }, data: { cancelledAt: new Date() } });
      await tx.salesOrder.update({
        where: { id: orderId },
        data: { totalCents: { increment: total }, returnedCents: { decrement: total } },
      });
      return readOrder(tx, orderId);
    });
    return orderDetail(row);
  }
}
