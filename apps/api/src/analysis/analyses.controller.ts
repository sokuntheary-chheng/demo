import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RateLimit } from '../common/rate-limit.guard.js';
import { IdentityService } from '../identity/identity.service.js';
import { readCookie, SESSION_COOKIE } from '../identity/session.guard.js';
import { AnalysisService } from './analysis.service.js';

@Controller('analyses')
export class AnalysesController {
  constructor(
    private readonly analyses: AnalysisService,
    private readonly identity: IdentityService,
  ) {}

  @Post()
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
}
