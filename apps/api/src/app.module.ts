import { Module } from '@nestjs/common';
import { DemoTenantGuard } from './common/tenant.js';
import { PrismaService } from './common/prisma.service.js';
import { ActivitiesController } from './modules/activities/activities.controller.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { HealthController } from './modules/health/health.controller.js';
import { TasksController } from './modules/tasks/tasks.controller.js';
import { WeatherController } from './modules/weather/weather.controller.js';

@Module({
  controllers: [
    HealthController,
    DashboardController,
    ActivitiesController,
    TasksController,
    WeatherController,
  ],
  providers: [PrismaService, DemoTenantGuard],
})
export class AppModule {}
