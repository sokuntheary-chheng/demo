import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  analysisIdSchema,
  createSupportMessageSchema,
  SUPPORT_KINDS,
  SUPPORT_STATUSES,
  updateSupportMessageSchema,
} from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { SupportService } from './support.service.js';

const listQuerySchema = z.object({
  status: z.enum(SUPPORT_STATUSES).optional(),
  kind: z.enum(SUPPORT_KINDS).optional(),
});

@Controller()
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('me/support')
  @Authenticated()
  @HttpCode(201)
  create(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.support.create(auth.user.id, parseOrThrow(createSupportMessageSchema, body));
  }

  @Get('me/support')
  @Authenticated()
  async mine(@Auth() auth: AuthContext) {
    return { items: await this.support.listMine(auth.user.id) };
  }

  @Get('admin/support')
  @Authenticated('admin', 'super_admin')
  async adminList(@Query() query: unknown) {
    const { status, kind } = parseOrThrow(listQuerySchema, query);
    return { items: await this.support.listForAdmin(status, kind) };
  }

  @Post('admin/support/:id')
  @Authenticated('admin', 'super_admin')
  @HttpCode(204)
  async adminUpdate(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    const { status, adminNote } = parseOrThrow(updateSupportMessageSchema, body);
    await this.support.update(auth.user, parseOrThrow(analysisIdSchema, id), status, adminNote);
  }
}
