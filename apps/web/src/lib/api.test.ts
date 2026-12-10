import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, request } from './api';

function respond(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 400, status, json: async () => body }) as Response));
}

afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('returns the parsed body', async () => {
    respond(200, { ok: true });
    expect(await request('/x')).toEqual({ ok: true });
  });

  it('turns the API error shape into an ApiRequestError', async () => {
    respond(422, { error: { code: 'outside_service_area', message: 'That point is outside the mapped Phnom Penh area.' } });
    await expect(request('/x')).rejects.toMatchObject({ code: 'outside_service_area', status: 422, message: 'That point is outside the mapped Phnom Penh area.' });
  });

  it('falls back to a plain message when the body is not the error shape', async () => {
    respond(502, null);
    await expect(request('/x')).rejects.toMatchObject({ code: 'request_failed', status: 502 });
  });

  it('reports an unreachable server in plain words', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))));
    const err = await request('/x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ code: 'network_error' });
    expect((err as Error).message).toMatch(/Could not reach/);
  });

  it('sends JSON bodies', async () => {
    respond(200, {});
    await request('/y', { method: 'POST', body: { a: 1 } });
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
  });
});
