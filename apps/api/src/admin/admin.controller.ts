import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  analysisIdSchema,
  setBusinessTypeActiveSchema,
  setUserActiveSchema,
  setUserRoleSchema,
  USER_ROLES,
} from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { AuditService } from '../audit/audit.service.js';
import { AdminService } from './admin.service.js';

const usersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(['active', 'suspended', 'deleted']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});

const jobsQuerySchema = z.object({ filter: z.enum(['active', 'failed', 'recent']).default('active') });

const auditQuerySchema = z.object({
  action: z.string().trim().max(60).optional(),
  before: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});


@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly audit: AuditService,
  ) {}

  @Get('overview')
  @Authenticated('admin', 'super_admin')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  @Authenticated('admin', 'super_admin')
  users(@Query() query: unknown) {
    return this.admin.listUsers(parseOrThrow(usersQuerySchema, query));
  }

  @Get('users/:id')
  @Authenticated('admin', 'super_admin')
  user(@Param('id') id: string) {
    return this.admin.userDetail(parseOrThrow(analysisIdSchema, id));
  }

  @Post('users/:id/active')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async setActive(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { active, reason } = parseOrThrow(setUserActiveSchema, body);
    await this.admin.setActive(auth.user, parseOrThrow(analysisIdSchema, id), active, reason);
  }

  @Post('users/:id/restore')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async restore(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.admin.restoreUser(auth.user, parseOrThrow(analysisIdSchema, id));
  }

  @Post('users/:id/role')
  @Authenticated('super_admin')
  @HttpCode(204)
  async setRole(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { role } = parseOrThrow(setUserRoleSchema, body);
    await this.admin.setRole(auth.user, parseOrThrow(analysisIdSchema, id), role);
  }

  @Get('business-types')
  @Authenticated('admin', 'super_admin')
  async businessTypes() {
    return { items: await this.admin.businessTypes() };
  }

  @Post('business-types/:slug/active')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async setBusinessTypeActive(@Auth() auth: AuthContext, @Param('slug') slug: string, @Body() body: unknown) {
    const { active, note } = parseOrThrow(setBusinessTypeActiveSchema, body);
    await this.admin.setBusinessTypeActive(auth.user, parseOrThrow(z.string().trim().min(1).max(100), slug), active, note);
  }

  @Get('plans')
  @Authenticated('admin', 'super_admin')
  async plans() {
    return { items: await this.admin.plans() };
  }

  @Get('usage')
  @Authenticated('admin', 'super_admin')
  async usage() {
    return { items: await this.admin.usage() };
  }

  @Get('jobs')
  @Authenticated('admin', 'super_admin')
  async jobs(@Query() query: unknown) {
    return { items: await this.admin.jobs(parseOrThrow(jobsQuerySchema, query).filter) };
  }

  @Post('jobs/:id/cancel')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async cancelJob(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.admin.cancelJob(auth.user, parseOrThrow(analysisIdSchema, id));
  }

  @Get('audit')
  @Authenticated('admin', 'super_admin')
  async auditLog(@Query() query: unknown) {
    return { items: await this.audit.list(parseOrThrow(auditQuerySchema, query)) };
  }
}
