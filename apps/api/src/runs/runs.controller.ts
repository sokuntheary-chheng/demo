import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { analysisIdSchema, createRunSchema, evaluateRunSchema, runDetailsSchema, RUN_STATUSES, updateRunSchema } from '@where2open/contracts';
import { z } from 'zod';
import { NeedsStorage } from '../common/storage.guard.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { RunDetailsService } from './run-details.service.js';
import { RunsService } from './runs.service.js';

const listQuerySchema = z.object({
  status: z.enum(RUN_STATUSES).optional(),
  businessTypeId: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['updated', 'name', 'score']).optional(),
});

@Controller()
export class RunsController {
  constructor(
    private readonly runs: RunsService,
    private readonly details: RunDetailsService,
  ) {}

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

  @Get('analysis-runs/summary')
  @Authenticated()
  summary(@Auth() auth: AuthContext) {
    return this.runs.summary(auth.user.id);
  }

  @Get('analysis-runs/trash')
  @Authenticated()
  async trash(@Auth() auth: AuthContext) {
    return { items: await this.runs.trash(auth.user.id) };
  }

  @Post('analysis-runs/evaluate')
  @NeedsStorage()
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(202)
  evaluate(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.runs.evaluate(auth.user.id, parseOrThrow(evaluateRunSchema, body));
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
  @NeedsStorage()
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

  @Post('analysis-runs/:id/archive')
  @Authenticated()
  @HttpCode(200)
  archive(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.archive(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Post('analysis-runs/:id/restore')
  @Authenticated()
  @HttpCode(200)
  restore(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.restore(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Post('analysis-runs/:id/rerun')
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(202)
  rerun(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.rerun(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Get('analysis-runs/:id/cells')
  @Authenticated()
  cells(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.cells(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Post('analysis-runs/:id/details')
  @NeedsStorage()
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(200)
  detailsFor(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    return this.details.ensure(auth.user.id, parseOrThrow(analysisIdSchema, id), parseOrThrow(runDetailsSchema, body).cellIndex);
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

  @Post('analysis-runs/:id/untrash')
  @Authenticated()
  @HttpCode(200)
  untrash(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.runs.untrash(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Delete('analysis-runs/:id/permanent')
  @Authenticated()
  @HttpCode(204)
  async purge(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.runs.purge(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }

  @Delete('analysis-runs/:id')
  @Authenticated()
  @HttpCode(204)
  async remove(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.runs.remove(auth.user.id, parseOrThrow(analysisIdSchema, id));
  }
}
