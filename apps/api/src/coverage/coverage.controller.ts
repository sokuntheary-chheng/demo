import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { candidateQuerySchema, coverageQuerySchema, waitlistSchema } from '@where2open/contracts';
import { CandidatesService } from '../candidates/candidates.service.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { CoverageService } from './coverage.service.js';
import { WaitlistService } from './waitlist.service.js';

@Controller()
export class CoverageController {
  constructor(
    private readonly coverage: CoverageService,
    private readonly candidates: CandidatesService,
    private readonly waitlist: WaitlistService,
  ) {}

  @Get('coverage')
  @Authenticated()
  @RateLimit('analyses')
  get(@Query() query: unknown) {
    return this.coverage.coverage(parseOrThrow(coverageQuerySchema, query));
  }

  @Get('candidates/preview')
  @Authenticated()
  @RateLimit('analyses')
  preview(@Query() query: unknown) {
    return this.candidates.preview(parseOrThrow(candidateQuerySchema, query));
  }

  @Get('me/waitlist')
  @Authenticated()
  async list(@Auth() auth: AuthContext) {
    return { cityCodes: await this.waitlist.list(auth.user.id) };
  }

  @Post('me/waitlist')
  @Authenticated()
  @HttpCode(201)
  async join(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { cityCode } = parseOrThrow(waitlistSchema, body);
    return { cityCodes: await this.waitlist.join(auth.user.id, cityCode) };
  }

  @Delete('me/waitlist/:cityCode')
  @Authenticated()
  @HttpCode(204)
  async leave(@Auth() auth: AuthContext, @Param('cityCode') cityCode: string) {
    await this.waitlist.leave(auth.user.id, cityCode);
  }
}
