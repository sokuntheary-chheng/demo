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

describe('API base URL', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadWith(url: string | undefined) {
    vi.resetModules();
    if (url === undefined) vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    else vi.stubEnv('NEXT_PUBLIC_API_URL', url);
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }) as Response);
    vi.stubGlobal('fetch', fetchMock);
    const mod = await import('./api');
    await mod.request('/analyses');
    return (fetchMock.mock.calls[0] as unknown as [string])[0];
  }

  it('calls /api (rewritten by Next) when no API URL is set', async () => {
    expect(await loadWith(undefined)).toBe('/api/analyses');
  });

  it('calls the API directly when NEXT_PUBLIC_API_URL is set, ignoring a trailing slash', async () => {
    expect(await loadWith('https://where2open-api.onrender.com/')).toBe('https://where2open-api.onrender.com/analyses');
    expect(await loadWith('https://api.example.test')).toBe('https://api.example.test/analyses');
  });
});
