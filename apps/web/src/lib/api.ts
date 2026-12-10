import type {
  AnalysisResult,
  BusinessType,
  ComparisonResult,
  DatasetInfo,
  ExplainResult,
  LayerCollection,
} from './types';

export class ApiRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/**
 * Locally, and by default, the browser calls /api and Next rewrites it to the API. In the hosted setup the browser
 * calls the API directly (NEXT_PUBLIC_API_URL, set at build time and not secret), so the API sees each visitor's
 * own IP address for its rate limits and there is no extra hop through the web host.
 */
const BASE = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/+$/, '');
const TIMEOUT_MS = 20_000;

export async function request<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  init.signal?.addEventListener('abort', () => controller.abort());
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: init.body === undefined ? undefined : { 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
      cache: 'no-store',
    });
    const payload: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const err = (payload as { error?: { code?: string; message?: string } } | null)?.error;
      throw new ApiRequestError(err?.code ?? 'request_failed', err?.message ?? `The server answered ${res.status}.`, res.status);
    }
    return payload as T;
  } catch (e) {
    if (e instanceof ApiRequestError) throw e;
    if (init.signal?.aborted) throw e;
    if ((e as Error).name === 'AbortError') throw new ApiRequestError('timeout', 'The request took too long. Please try again.', 0);
    throw new ApiRequestError('network_error', 'Could not reach the Where2Open server. Check that the API is running.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  businessTypes: () => request<{ items: BusinessType[] }>('/business-types').then((r) => r.items),
  datasets: () => request<{ items: DatasetInfo[] }>('/datasets').then((r) => r.items),
  demoSites: () => request<{ items: AnalysisResult[]; note: string }>('/demo/sites'),
  analyse: (body: { lng: number; lat: number; radiusM: number; businessTypeId: string }) =>
    request<AnalysisResult>('/analyses', { method: 'POST', body }),
  compare: (analysisIds: string[]) => request<ComparisonResult>('/comparisons', { method: 'POST', body: { analysisIds } }),
  explain: (analysisIds: string[], question: string) => request<ExplainResult>('/ai/explain', { method: 'POST', body: { analysisIds, question } }),
  layer: (name: string, params: Record<string, string | number>, signal?: AbortSignal) => {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    return request<LayerCollection>(`/layers/${name}?${qs.toString()}`, { signal });
  },
};
