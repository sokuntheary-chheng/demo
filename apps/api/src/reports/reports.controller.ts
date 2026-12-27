import { Controller, Delete, Get, HttpCode, Param, Post, Res, StreamableFile } from '@nestjs/common';
import { analysisIdSchema } from '@where2open/contracts';
import type { Response } from 'express';
import { NeedsStorage } from '../common/storage.guard.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { ReportsService, type Download } from './reports.service.js';

function send(res: Response, file: Download): StreamableFile {
  res.set({
    'Content-Type': file.contentType,
    'Content-Disposition': `attachment; filename="${file.filename}"`,
    'Cache-Control': 'private, no-store',
  });
  return new StreamableFile(typeof file.body === 'string' ? Buffer.from(file.body, 'utf8') : file.body);
}

const id = (value: string) => parseOrThrow(analysisIdSchema, value);

@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('analysis-runs/:id/reports')
  @NeedsStorage()
  @Authenticated()
  @RateLimit('analyses')
  @HttpCode(201)
  create(@Auth() auth: AuthContext, @Param('id') runId: string) {
    return this.reports.create(auth.user.id, id(runId));
  }

  @Get('analysis-runs/:id/reports')
  @Authenticated()
  async listForRun(@Auth() auth: AuthContext, @Param('id') runId: string) {
    return { items: await this.reports.list(auth.user.id, id(runId)) };
  }

  @Get('me/reports')
  @Authenticated()
  async list(@Auth() auth: AuthContext) {
    return { items: await this.reports.list(auth.user.id) };
  }

  @Get('reports/:id')
  @Authenticated()
  get(@Auth() auth: AuthContext, @Param('id') reportId: string) {
    return this.reports.get(auth.user.id, id(reportId));
  }

  @Get('reports/:id/pdf')
  @Authenticated()
  @RateLimit('analyses')
  async pdf(@Auth() auth: AuthContext, @Param('id') reportId: string, @Res({ passthrough: true }) res: Response) {
    return send(res, await this.reports.pdf(auth.user.id, id(reportId)));
  }

  @Get('reports/:id/csv')
  @Authenticated()
  async csv(@Auth() auth: AuthContext, @Param('id') reportId: string, @Res({ passthrough: true }) res: Response) {
    return send(res, await this.reports.csv(auth.user.id, id(reportId)));
  }

  @Delete('reports/:id')
  @Authenticated()
  @HttpCode(204)
  async remove(@Auth() auth: AuthContext, @Param('id') reportId: string) {
    await this.reports.remove(auth.user.id, id(reportId));
  }

  @Post('reports/:id/shares')
  @Authenticated()
  @HttpCode(201)
  createShare(@Auth() auth: AuthContext, @Param('id') reportId: string) {
    return this.reports.createShare(auth.user.id, id(reportId));
  }

  @Get('reports/:id/shares')
  @Authenticated()
  async shares(@Auth() auth: AuthContext, @Param('id') reportId: string) {
    return { items: await this.reports.listShares(auth.user.id, id(reportId)) };
  }

  @Delete('reports/:id/shares/:shareId')
  @Authenticated()
  @HttpCode(204)
  async revoke(@Auth() auth: AuthContext, @Param('id') reportId: string, @Param('shareId') shareId: string) {
    await this.reports.revokeShare(auth.user.id, id(reportId), id(shareId));
  }
}

/** A shared report is read-only and needs a signed-in viewer. The token alone is not enough. */
@Controller('shared')
export class SharedReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get(':token')
  @Authenticated()
  view(@Param('token') token: string) {
    return this.reports.viewShared(token);
  }

  @Get(':token/pdf')
  @Authenticated()
  @RateLimit('analyses')
  async pdf(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    return send(res, await this.reports.sharedPdf(token));
  }
}
