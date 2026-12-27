import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Req } from '@nestjs/common';
import { saveSiteSchema } from '@where2open/contracts';
import type { Request } from 'express';
import { DailyLimit } from '../common/daily-limit.guard.js';
import { NeedsStorage } from '../common/storage.guard.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { IdentityService, type AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated, readCookie, SESSION_COOKIE } from '../identity/session.guard.js';
import { SavedService } from './saved.service.js';
import { AnalysisService } from './analysis.service.js';
import { InsightService } from './insight.service.js';

@Controller('analyses')
export class AnalysesController {
  constructor(
    private readonly analyses: AnalysisService,
    private readonly identity: IdentityService,
    private readonly saved: SavedService,
    private readonly insight: InsightService,
  ) {}

  @Post()
  @DailyLimit('analyses')
  @NeedsStorage()
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.analyses.create(body);
  }

  /** Guest analyses are open by id. An analysis that belongs to a run is only returned to its owner. */
  @Get(':id')
  async get(@Param('id') id: string, @Req() req: Request) {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    const auth = token ? await this.identity.authenticate(token) : null;
    return this.analyses.get(id, auth?.user.id);
  }

  @Get(':id/catchments')
  @Authenticated()
  async catchments(@Auth() auth: AuthContext, @Param('id') id: string) {
    return { items: await this.analyses.catchments(id, auth.user.id) };
  }

  @Get(':id/insight')
  @Authenticated()
  @RateLimit('analyses')
  siteInsight(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.insight.insight(id, auth.user.id);
  }

  @Get(':id/saved')
  @Authenticated()
  savedState(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.saved.get(auth.user.id, id);
  }

  @Put(':id/save')
  @Authenticated()
  save(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    return this.saved.save(auth.user.id, id, parseOrThrow(saveSiteSchema, body ?? {}).note);
  }

  @Delete(':id/save')
  @Authenticated()
  @HttpCode(204)
  async unsave(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.saved.remove(auth.user.id, id);
  }
}
