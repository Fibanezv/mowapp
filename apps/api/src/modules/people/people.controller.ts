import { Controller, Get, Inject } from '@nestjs/common';
import type { PersonView } from '@mowapp/shared';
import { Anyone, OrgId } from '../../common/access.js';
import { PrismaService } from '../../common/prisma.service.js';

/** Nombres del equipo, para repartir tareas. Los correos y el resto solo los ve quien lo gestiona. */
@Controller('people')
export class PeopleController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Anyone()
  @Get()
  async list(@OrgId() organizationId: string): Promise<PersonView[]> {
    const rows = await this.db.membership.findMany({
      where: { organizationId, active: true },
      select: { user: { select: { id: true, name: true } } },
      orderBy: { user: { name: 'asc' } },
    });
    return rows.map((m) => m.user);
  }
}
