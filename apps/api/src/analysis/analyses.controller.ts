import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';

@Controller('analyses')
export class AnalysesController {
  constructor(private readonly analyses: AnalysisService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.analyses.create(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.analyses.get(id);
  }
}
