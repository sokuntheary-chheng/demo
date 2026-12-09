import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor(config: ConfigService) {
    this.pool = new Pool({
      connectionString: config.get<string>('DATABASE_URL'),
      connectionTimeoutMillis: 3000,
    });
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch (error) {
      const { code, message } = error as { code?: string; message?: string };
      this.logger.warn(`Database ping failed${code ? ` (${code})` : ''}: ${message ?? 'unknown error'}`);
      return false;
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
