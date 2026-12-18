import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [IdentityModule, AuditModule],
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
