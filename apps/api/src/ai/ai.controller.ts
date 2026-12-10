import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AnalystService } from './analyst.service.js';

@Controller('ai')
export class AiController {
  constructor(private readonly analyst: AnalystService) {}

  @Post('explain')
  @HttpCode(200)
  explain(@Body() body: unknown) {
    return this.analyst.explain(body);
  }
}
