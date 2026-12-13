import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { AnalystService } from './analyst.service.js';

@Controller('me/advisor')
export class MyAdvisorController {
  constructor(private readonly analyst: AnalystService) {}

  @Post()
  @Authenticated()
  @RateLimit('ai')
  @HttpCode(200)
  ask(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.analyst.explainForUser(auth.user.id, body);
  }
}
