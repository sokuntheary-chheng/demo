import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { analysisIdSchema, createUpgradeRequestSchema, nonRenewalSchema } from '@where2open/contracts';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { BillingService } from './billing.service.js';

@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  async plans() {
    return { items: await this.billing.listPlans() };
  }

  @Get('me/subscription')
  @Authenticated()
  subscription(@Auth() auth: AuthContext) {
    return this.billing.subscriptionFor(auth.user.id);
  }

  @Get('me/subscription/history')
  @Authenticated()
  async history(@Auth() auth: AuthContext) {
    return { items: await this.billing.history(auth.user.id) };
  }

  @Put('me/subscription/non-renewal')
  @Authenticated()
  @HttpCode(204)
  async nonRenewal(@Auth() auth: AuthContext, @Body() body: unknown) {
    await this.billing.setNonRenewal(auth.user.id, parseOrThrow(nonRenewalSchema, body).cancel);
  }

  @Get('me/payments')
  @Authenticated()
  async payments(@Auth() auth: AuthContext) {
    return { items: await this.billing.payments(auth.user.id) };
  }

  @Post('me/upgrade-requests')
  @Authenticated()
  @HttpCode(201)
  createRequest(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.billing.createRequest(auth.user.id, parseOrThrow(createUpgradeRequestSchema, body));
  }

  @Get('me/upgrade-requests/:id')
  @Authenticated()
  requestDetail(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.billing.requestDetail(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Delete('me/upgrade-requests/:id')
  @Authenticated()
  @HttpCode(204)
  async cancelRequest(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.billing.cancelRequest(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }
}
