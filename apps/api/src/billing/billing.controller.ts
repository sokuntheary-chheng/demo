import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  analysisIdSchema,
  approveUpgradeRequestSchema,
  createUpgradeRequestSchema,
  rejectUpgradeRequestSchema,
} from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { BillingService } from './billing.service.js';

const statusSchema = z.enum(['pending', 'approved', 'rejected', 'cancelled']).default('pending');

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

  @Post('me/upgrade-requests')
  @Authenticated()
  @HttpCode(201)
  createRequest(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { planCode, message } = parseOrThrow(createUpgradeRequestSchema, body);
    return this.billing.createRequest(auth.user.id, planCode, message);
  }

  @Delete('me/upgrade-requests/:id')
  @Authenticated()
  @HttpCode(204)
  async cancelRequest(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.billing.cancelRequest(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Get('admin/upgrade-requests')
  @Authenticated('admin', 'super_admin')
  async adminList(@Query('status') status: string | undefined) {
    return { items: await this.billing.listForAdmin(parseOrThrow(statusSchema, status)) };
  }

  @Post('admin/upgrade-requests/:id/approve')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async approve(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { expiresAt, note } = parseOrThrow(approveUpgradeRequestSchema, body);
    await this.billing.approve(auth.user.id, parseOrThrow(analysisIdSchema, id), expiresAt, note);
  }

  @Post('admin/upgrade-requests/:id/reject')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async reject(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { note } = parseOrThrow(rejectUpgradeRequestSchema, body);
    await this.billing.reject(auth.user.id, parseOrThrow(analysisIdSchema, id), note);
  }
}
