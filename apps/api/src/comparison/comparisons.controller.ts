import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { DailyLimit } from '../common/daily-limit.guard.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { NeedsStorage } from '../common/storage.guard.js';
import { Authenticated } from '../identity/session.guard.js';
import { ComparisonsService } from './comparisons.service.js';

@Controller('comparisons')
export class ComparisonsController {
  constructor(private readonly comparisons: ComparisonsService) {}

  @Post()
  @RateLimit('comparisons')
  @DailyLimit('comparisons')
  @NeedsStorage()
  @Authenticated()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.comparisons.create(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.comparisons.get(id);
  }
}
