import { Module } from '@nestjs/common';
import { IdentityController } from './identity.controller.js';
import { IdentityService } from './identity.service.js';
import { DevMailer, Mailer } from './mailer.js';
import { SessionGuard } from './session.guard.js';

@Module({
  controllers: [IdentityController],
  providers: [IdentityService, SessionGuard, { provide: Mailer, useClass: DevMailer }],
  exports: [IdentityService, SessionGuard],
})
export class IdentityModule {}
