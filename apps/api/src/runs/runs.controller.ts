import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { analysisIdSchema, createRunSchema, RUN_STATUSES, updateRunSchema } from '@where2open/contracts';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { RunsService } from './runs.service.js';

const listQuerySchema = z.object({
  status: z.enum(RUN_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['updated', 'name', 'score']).optional(),
});

@Controller()
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Get('areas')
  areas() {
    return this.runs.areas();
  }

  @Get('businesses')
  @Authenticated()
  async businesses(@Auth() auth: AuthContext) {
    return { items: await this.runs.businesses(auth.user.id) };
  }

  @Post('analysis-runs')
  @Authenticated()
  @HttpCode(201)
  create(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.runs.create(auth.user.id, parseOrThrow(createRunSchema, body));
  }

  @Get('analysis-runs')
  @Authenticated()
  async list(@Auth() auth: AuthContext, @Query() query: unknown) {
    return { items: await this.runs.list(auth.user.id, parseOrThrow(listQuerySchema, query)) };
  }

  @Get('analysis-runs/:id')
  @Authenticated()
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.get(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Patch('analysis-runs/:id')
  @Authenticated()
  update(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    return this.runs.update(auth.user.id, parseOrThrow(analysisIdSchema, id), parseOrThrow(updateRunSchema, body));
  }

  @Post('analysis-runs/:id/generate')
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(202)
  generate(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.generate(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Post('analysis-runs/:id/cancel')
  @Authenticated()
  @HttpCode(200)
  cancel(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.cancel(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Post('analysis-runs/:id/duplicate')
  @Authenticated()
  @HttpCode(201)
  duplicate(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.duplicate(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Get('analysis-runs/:id/results')
  @Authenticated()
  results(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.results(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Delete('analysis-runs/:id')
  @Authenticated()
  @HttpCode(204)
  async remove(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.runs.remove(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }
}
