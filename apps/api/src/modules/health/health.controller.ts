import { Controller, Get, Inject } from '@nestjs/common';
import { Public } from '../../common/access.js';
import { PrismaService } from '../../common/prisma.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  async check() {
    await this.db.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
