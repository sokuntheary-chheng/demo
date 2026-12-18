import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { EntitlementService } from '../billing/entitlement.service.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { AnalystService } from './analyst.service.js';

@Controller('me/advisor')
export class MyAdvisorController {
  constructor(
    private readonly analyst: AnalystService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Post()
  @Authenticated()
  @RateLimit('ai')
  @HttpCode(200)
  async ask(@Auth() auth: AuthContext, @Body() body: unknown) {
    const ids = (body as { analysisIds?: unknown } | null)?.analysisIds;
    if (Array.isArray(ids)) await this.entitlements.assertCompareLimit(auth.user.id, ids.length);
    return this.analyst.explainForUser(auth.user.id, body);
  }
}
