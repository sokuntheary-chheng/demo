var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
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
let BillingModule = class BillingModule {
};
BillingModule = __decorate([
    Module({
        imports: [IdentityModule, AuditModule, NotificationsModule],
        controllers: [BillingController, SubscriptionAdminController],
        providers: [BillingService, EntitlementService, SubscriptionAdminService, SubscriptionLifecycleService],
        exports: [EntitlementService],
    })
], BillingModule);
export { BillingModule };
//# sourceMappingURL=billing.module.js.map