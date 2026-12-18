import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ComparisonsService } from './comparisons.service.js';

@Controller('comparisons')
export class ComparisonsController {
  constructor(private readonly comparisons: ComparisonsService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.comparisons.create(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.comparisons.get(id);
  }
}
