import { CanActivate, Injectable, Logger, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from './api-error.js';
import { positiveInt } from './env.js';

const CHECK_MS = 60 * 1000;
const MB = 1024 * 1024;

/**
 * Refuses new stored work before the database is full, so signing in, reading and deleting keep working. Deleting rows
 * does not shrink the measured size at once, so raise STORAGE_LIMIT_MB or run VACUUM FULL after a clean-up.
 */
@Injectable()
export class StorageGuard implements CanActivate {
  private readonly logger = new Logger(StorageGuard.name);
  private checked: { at: number; mb: number } | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(): Promise<boolean> {
    const limit = positiveInt(this.config.get<string>('STORAGE_LIMIT_MB'), 430);
    if ((await this.sizeMb()) >= limit) {
      throw new ApiError(503, 'storage_full', 'New analyses and reports are paused because storage is nearly full.');
    }
    return true;
  }

  private async sizeMb(): Promise<number> {
    if (this.checked && Date.now() - this.checked.at < CHECK_MS) return this.checked.mb;
    const [row] = await this.prisma.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database()) AS bytes`;
    const mb = Number(row.bytes) / MB;
    this.checked = { at: Date.now(), mb };
    if (mb >= positiveInt(this.config.get<string>('STORAGE_WARN_MB'), 300)) {
      this.logger.warn(`Database size is ${Math.round(mb)} MB`);
    }
    return mb;
  }
}

/** Marks a route that stores new data. */
export const NeedsStorage = () => UseGuards(StorageGuard);
