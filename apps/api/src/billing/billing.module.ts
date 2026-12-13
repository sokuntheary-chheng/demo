import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { EntitlementService } from './entitlement.service.js';

@Module({
  imports: [IdentityModule, AuditModule],
  controllers: [BillingController],
  providers: [BillingService, EntitlementService],
  exports: [EntitlementService],
})
export class BillingModule {}
