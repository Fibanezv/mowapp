import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import {
  type AreaUnit,
  can,
  type OrganizationInput,
  organizationInput,
  type OrganizationView,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import type { Organization } from '../../generated/prisma/client.js';
import { toNumber } from '../../common/mappers.js';
import { ZodPipe } from '../../common/zod.pipe.js';

const view = (who: Identity, o: Organization): OrganizationView => ({
  name: o.name,
  taxId: o.taxId,
  address: o.address,
  phone: o.phone,
  areaUnit: o.areaUnit as AreaUnit,
  hourCost: can(who.role, 'costs.manage') ? toNumber(o.hourCost) : null,
});

@Controller('organization')
export class OrganizationController {
  constructor(@Inject(Audit) private readonly audit: Audit) {}

  @Anyone()
  @Get()
  read(@Who() who: Identity): OrganizationView {
    return view(who, who.session.organization);
  }

  @Allow('organization.edit')
  @Patch()
  async update(
    @Who() who: Identity,
    @Body(new ZodPipe(organizationInput)) data: OrganizationInput,
  ): Promise<OrganizationView> {
    const id = who.organizationId;
    const row = await this.audit.run(who, 'organization.update', id, async (tx) => {
      // Las horas que se anotaron antes de poner precio toman el primero que se escribe.
      if (data.hourCost != null)
        await tx.activity.updateMany({
          where: { organizationId: id, hourCost: null, kind: { not: 'riego' } },
          data: { hourCost: data.hourCost },
        });
      return tx.organization.update({ where: { id }, data });
    });
    return view(who, row);
  }
}
