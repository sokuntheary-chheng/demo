import { Controller, Get } from '@nestjs/common';
import { BusinessTypesService } from './business-types.service.js';

@Controller('business-types')
export class BusinessTypesController {
  constructor(private readonly types: BusinessTypesService) {}

  @Get()
  async list() {
    return { items: await this.types.listActive(), note: 'Preset weights are heuristics, not empirically validated.' };
  }
}
