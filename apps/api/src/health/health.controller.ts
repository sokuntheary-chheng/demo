import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service.js';

@Controller()
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'where2open-api' };
  }

  @Get('ready')
  async ready() {
    if (!(await this.db.ping())) {
      throw new ServiceUnavailableException({ status: 'not_ready', database: 'unavailable' });
    }
    return { status: 'ready', database: 'ok' };
  }
}
