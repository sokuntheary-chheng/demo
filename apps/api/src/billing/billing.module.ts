import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { EntitlementService } from './entitlement.service.js';
import { SubscriptionAdminController } from './subscription-admin.controller.js';
import { SubscriptionLifecycleService } from './subscription-lifecycle.service.js';
import { SubscriptionAdminService } from './subscription-admin.service.js';

@Module({
  imports: [IdentityModule, AuditModule, NotificationsModule],
  controllers: [BillingController, SubscriptionAdminController],
  providers: [BillingService, EntitlementService, SubscriptionAdminService, SubscriptionLifecycleService],
  exports: [EntitlementService],
})
export class BillingModule {}
