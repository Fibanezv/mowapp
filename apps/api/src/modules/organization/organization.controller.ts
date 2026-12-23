import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import {
  type AreaUnit,
  type OrganizationInput,
  organizationInput,
  type OrganizationView,
} from '@mowapp/shared';
import { Allow, Anyone, type Identity, Who } from '../../common/access.js';
import { Audit } from '../../common/audit.js';
import type { Organization } from '../../generated/prisma/client.js';
import { ZodPipe } from '../../common/zod.pipe.js';

const view = (o: Organization): OrganizationView => ({
  name: o.name,
  taxId: o.taxId,
  address: o.address,
  phone: o.phone,
  areaUnit: o.areaUnit as AreaUnit,
});

@Controller('organization')
export class OrganizationController {
  constructor(@Inject(Audit) private readonly audit: Audit) {}

  @Anyone()
  @Get()
  read(@Who() who: Identity): OrganizationView {
    return view(who.session.organization);
  }

  @Allow('organization.edit')
  @Patch()
  async update(
    @Who() who: Identity,
    @Body(new ZodPipe(organizationInput)) data: OrganizationInput,
  ): Promise<OrganizationView> {
    const id = who.organizationId;
    return view(
      await this.audit.run(who, 'organization.update', id, (tx) =>
        tx.organization.update({ where: { id }, data }),
      ),
    );
  }
}
