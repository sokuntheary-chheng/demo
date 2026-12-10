import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from './database.service.js';

describe('DatabaseService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns false and logs a warning without the connection string when the database is unreachable', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const config = { get: () => 'postgresql://user:s3cret-pass@127.0.0.1:1/db' } as unknown as ConfigService;
    const service = new DatabaseService(config);

    expect(await service.ping()).toBe(false);
    await service.onModuleDestroy();

    expect(warn).toHaveBeenCalledTimes(1);
    const logged = String(warn.mock.calls[0][0]);
    expect(logged).toContain('Database ping failed');
    expect(logged).not.toContain('s3cret-pass');
  });
});
