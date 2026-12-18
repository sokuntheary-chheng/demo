import { Controller, Get } from '@nestjs/common';
import { DemoService } from './demo.service.js';

@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get('sites')
  async sites() {
    return {
      items: await this.demo.list(),
      note: 'Demo candidates: three reference points scored at 1 km for the demonstration. They are not listings or recommendations.',
    };
  }
}
