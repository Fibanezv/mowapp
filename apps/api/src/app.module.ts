import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AccessGuard } from './common/access.js';
import { Attempts } from './common/attempts.js';
import { Audit, AuditCheck } from './common/audit.js';
import { PrismaService } from './common/prisma.service.js';
import { ActivitiesController } from './modules/activities/activities.controller.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { HealthController } from './modules/health/health.controller.js';
import { OrganizationController } from './modules/organization/organization.controller.js';
import { ProfileController } from './modules/profile/profile.controller.js';
import { TasksController } from './modules/tasks/tasks.controller.js';
import { TeamController } from './modules/team/team.controller.js';
import { WeatherController } from './modules/weather/weather.controller.js';

@Module({
  controllers: [
    HealthController,
    AuthController,
    ProfileController,
    OrganizationController,
    TeamController,
    DashboardController,
    ActivitiesController,
    TasksController,
    WeatherController,
  ],
  providers: [
    PrismaService,
    Audit,
    Attempts,
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditCheck },
  ],
})
export class AppModule {}
