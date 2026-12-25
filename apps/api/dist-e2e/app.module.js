var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountModule } from './account/account.module.js';
import { AdminModule } from './admin/admin.module.js';
import { AiModule } from './ai/ai.module.js';
import { AnalysisModule } from './analysis/analysis.module.js';
import { BillingModule } from './billing/billing.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ComparisonModule } from './comparison/comparison.module.js';
import { AreasModule } from './areas/areas.module.js';
import { CoverageModule } from './coverage/coverage.module.js';
import { FeedbackModule } from './feedback/feedback.module.js';
import { HealthModule } from './health/health.module.js';
import { IdentityModule } from './identity/identity.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { RunsModule } from './runs/runs.module.js';
import { SupportModule } from './support/support.module.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [
            ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'] }),
            PrismaModule,
            HealthModule,
            CatalogModule,
            AnalysisModule,
            ComparisonModule,
            AiModule,
            IdentityModule,
            BillingModule,
            RunsModule,
            CoverageModule,
            AreasModule,
            NotificationsModule,
            ReportsModule,
            AdminModule,
            SupportModule,
            FeedbackModule,
            AccountModule,
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map