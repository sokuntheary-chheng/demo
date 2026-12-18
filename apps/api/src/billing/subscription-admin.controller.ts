import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  activateRequestSchema,
  adminSubscriptionActionSchema,
  analysisIdSchema,
  approveUpgradeRequestSchema,
  BILLING_PERIODS,
  recordPaymentSchema,
  rejectUpgradeRequestSchema,
  REQUEST_STATUSES,
  reviewRequestSchema,
  SUBSCRIPTION_STATUSES,
  updatePlanConfigSchema,
  verifyPaymentSchema,
} from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { SubscriptionAdminService } from './subscription-admin.service.js';

const page = { page: z.coerce.number().int().min(1).max(10000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) };

const requestQuery = z.object({
  status: z.enum([...REQUEST_STATUSES, 'all']).default('pending'),
  type: z.string().max(40).optional(),
  plan: z.string().max(40).optional(),
  q: z.string().trim().max(100).optional(),
  assigned: z.enum(['me', 'none']).optional(),
  sort: z.enum(['newest', 'oldest']).default('oldest'),
  ...page,
});

const subscriptionQuery = z.object({
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  plan: z.string().max(40).optional(),
  period: z.enum(BILLING_PERIODS).optional(),
  expiringInDays: z.coerce.number().int().min(1).max(365).optional(),
  q: z.string().trim().max(100).optional(),
  ...page,
});

@Controller('admin')
export class SubscriptionAdminController {
  constructor(private readonly admin: SubscriptionAdminService) {}

  @Get('subscriptions/overview')
  @Authenticated('admin', 'super_admin')
  overview() {
    return this.admin.overview();
  }

  @Get('subscriptions')
  @Authenticated('admin', 'super_admin')
  subscriptions(@Query() query: unknown) {
    return this.admin.listSubscriptions(parseOrThrow(subscriptionQuery, query));
  }

  @Get('subscriptions/:id/events')
  @Authenticated('admin', 'super_admin')
  async events(@Param('id') id: string) {
    return { items: await this.admin.subscriptionEvents(parseOrThrow(analysisIdSchema, id)) };
  }

  @Post('subscriptions/:id/action')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async action(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    await this.admin.subscriptionAction(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(adminSubscriptionActionSchema, body));
  }

  @Get('upgrade-requests')
  @Authenticated('admin', 'super_admin')
  listRequests(@Auth() auth: AuthContext, @Query() query: unknown) {
    return this.admin.listRequests(auth.user, parseOrThrow(requestQuery, query));
  }

  @Get('upgrade-requests/:id')
  @Authenticated('admin', 'super_admin')
  getRequest(@Param('id') id: string) {
    return this.admin.getRequest(parseOrThrow(analysisIdSchema, id));
  }

  @Post('upgrade-requests/:id/review')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async review(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    await this.admin.review(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(reviewRequestSchema, body));
  }

  @Post('upgrade-requests/:id/approve')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async approve(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    await this.admin.approve(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(approveUpgradeRequestSchema, body));
  }

  @Post('upgrade-requests/:id/activate')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async activate(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    await this.admin.activate(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(activateRequestSchema, body));
  }

  @Post('upgrade-requests/:id/reject')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async reject(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    await this.admin.reject(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(rejectUpgradeRequestSchema, body).note);
  }

  @Post('payments')
  @Authenticated('admin', 'super_admin')
  @HttpCode(201)
  recordPayment(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.admin.recordPayment(auth.user, parseOrThrow(recordPaymentSchema, body));
  }

  @Post('payments/:id/verify')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async verify(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { outcome, note } = parseOrThrow(verifyPaymentSchema, body);
    await this.admin.verifyPayment(auth.user, parseOrThrow(analysisIdSchema, id), outcome, note);
  }

  @Get('plan-config')
  @Authenticated('admin', 'super_admin')
  async plans() {
    return { items: await this.admin.listPlansForAdmin() };
  }

  @Patch('plan-config/:code')
  @Authenticated('super_admin')
  updatePlan(@Auth() auth: AuthContext, @Param('code') code: string, @Body() body: unknown) {
    return this.admin.updatePlan(auth.user, parseOrThrow(z.string().min(1).max(40), code), parseOrThrow(updatePlanConfigSchema, body));
  }
}
