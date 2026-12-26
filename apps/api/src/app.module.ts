import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AccessGuard } from './common/access.js';
import { Attempts } from './common/attempts.js';
import { Audit, AuditCheck } from './common/audit.js';
import { PrismaService } from './common/prisma.service.js';
import { ActivitiesController } from './modules/activities/activities.controller.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { FiguresController } from './modules/dashboard/figures.controller.js';
import { HealthController } from './modules/health/health.controller.js';
import { OrganizationController } from './modules/organization/organization.controller.js';
import { ProfileController } from './modules/profile/profile.controller.js';
import { TasksController } from './modules/tasks/tasks.controller.js';
import { TeamController } from './modules/team/team.controller.js';
import { WeatherController } from './modules/weather/weather.controller.js';
import { FarmsController } from './modules/field/farms.controller.js';
import { PlotsController } from './modules/field/plots.controller.js';
import { CropsController } from './modules/field/crops.controller.js';
import { CampaignsController } from './modules/field/campaigns.controller.js';
import { PlantingsController } from './modules/field/plantings.controller.js';
import { ItemsController } from './modules/stock/items.controller.js';
import { LotsController } from './modules/stock/lots.controller.js';
import { MovementsController } from './modules/stock/movements.controller.js';
import { CustomersController } from './modules/sales/customers.controller.js';
import { OrdersController } from './modules/sales/orders.controller.js';
import { CancellationsController } from './modules/sales/cancellations.controller.js';
import { SuppliersController } from './modules/costs/suppliers.controller.js';
import { PurchasesController } from './modules/costs/purchases.controller.js';
import { ExpensesController } from './modules/costs/expenses.controller.js';
import { CostsController } from './modules/costs/costs.controller.js';
import { PeopleController } from './modules/people/people.controller.js';
import { NoticesController } from './modules/notices/notices.controller.js';

@Module({
  controllers: [
    HealthController,
    AuthController,
    ProfileController,
    OrganizationController,
    TeamController,
    DashboardController,
    FiguresController,
    ActivitiesController,
    TasksController,
    PeopleController,
    FarmsController,
    PlotsController,
    CropsController,
    CampaignsController,
    PlantingsController,
    ItemsController,
    MovementsController,
    LotsController,
    CustomersController,
    OrdersController,
    CancellationsController,
    SuppliersController,
    PurchasesController,
    ExpensesController,
    CostsController,
    WeatherController,
    NoticesController,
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
