import { describe, expect, it } from '@jest/globals';
import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ApiError } from './api-error.js';
import { ApiExceptionFilter } from './api-exception.filter.js';

interface Captured {
  status: number;
  body: { error: { code: string; message: string; details?: unknown } } & Record<string, unknown>;
}

function run(exception: unknown): Captured {
  let captured: Captured | undefined;
  const response = {
    status: (code: number) => ({ json: (body: Captured['body']) => void (captured = { status: code, body }) }),
  };
  const host = { switchToHttp: () => ({ getResponse: () => response }) } as never;
  new ApiExceptionFilter().catch(exception, host);
  return captured as Captured;
}

describe('ApiExceptionFilter', () => {
  it('keeps the one error shape for ApiError', () => {
    const r = run(new ApiError(422, 'validation_failed', 'bad', [{ path: 'x' }]));
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ error: { code: 'validation_failed', message: 'bad', details: [{ path: 'x' }] } });
  });

  it('wraps framework errors such as 404 and invalid JSON', () => {
    expect(run(new NotFoundException('Cannot GET /x')).body).toEqual({ error: { code: 'not_found', message: 'Cannot GET /x' } });
    expect(run(new BadRequestException('Unexpected token')).body.error.code).toBe('bad_request');
  });

  it('passes the readiness body through unchanged', () => {
    const body = { status: 'not_ready', database: 'unavailable' };
    expect(run(new ServiceUnavailableException(body)).body).toEqual(body);
  });

  it('hides the details of unexpected errors', () => {
    const r = run(new Error('password=secret leaked'));
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secret');
    expect(r.body.error.code).toBe('internal_error');
  });
});
