import { Module } from '@nestjs/common';
import { DemoPoolService } from './demo-pool.service.js';
import { IdentityController } from './identity.controller.js';
import { IdentityService } from './identity.service.js';
import { DevMailer, Mailer } from './mailer.js';
import { SessionGuard } from './session.guard.js';

@Module({
  controllers: [IdentityController],
  providers: [IdentityService, DemoPoolService, SessionGuard, { provide: Mailer, useClass: DevMailer }],
  exports: [IdentityService, DemoPoolService, SessionGuard],
})
export class IdentityModule {}
