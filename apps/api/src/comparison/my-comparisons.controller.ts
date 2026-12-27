import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { RateLimit } from '../common/rate-limit.guard.js';
import { NeedsStorage } from '../common/storage.guard.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { ComparisonsService } from './comparisons.service.js';

/** Comparisons of the user's own run sites. Everything here is scoped to the signed-in user. */
@Controller('me/comparisons')
export class MyComparisonsController {
  constructor(private readonly comparisons: ComparisonsService) {}

  @Get()
  @Authenticated()
  async list(@Auth() auth: AuthContext) {
    return { items: await this.comparisons.listForUser(auth.user.id) };
  }

  @Post('preview')
  @Authenticated()
  @HttpCode(200)
  preview(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.comparisons.previewForUser(auth.user.id, body);
  }

  @Post()
  @RateLimit('comparisons')
  @NeedsStorage()
  @Authenticated()
  @HttpCode(201)
  create(@Auth() auth: AuthContext, @Body() body: unknown) {
    return this.comparisons.createForUser(auth.user.id, body);
  }

  @Get(':id')
  @Authenticated()
  get(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.comparisons.getForUser(auth.user.id, id);
  }

  @Put(':id')
  @Authenticated()
  update(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: unknown) {
    return this.comparisons.updateForUser(auth.user.id, id, body);
  }

  @Delete(':id')
  @Authenticated()
  @HttpCode(204)
  async remove(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.comparisons.removeForUser(auth.user.id, id);
  }
}
