import type {
  AdminJobRow,
  AdminOverview,
  AdminPlanRow,
  AdminSupportMessageView,
  AdminUpgradeRequestView,
  AdminUsageRow,
  AdminUserDetail,
  AdminUserRow,
  AreasView,
  AuditEventView,
  BusinessView,
  CatchmentView,
  CandidateSummary,
  CoverageView,
  CreateSupportMessage,
  CreatedShare,
  DraftInputs,
  SupportKind,
  SupportMessageView,
  SupportStatus,
  UserRole,
  MyComparisonSummary,
  ReportData,
  ReportShareView,
  ReportSummary,
  NotificationView,
  RunCellsView,
  RunResultsView,
  RunsSummaryView,
  RunView,
  SavedItemView,
  SavedSiteView,
  SessionUser,
  SharedReportView,
  SubscriptionView,
  UpgradeRequestView,
  WaitlistView,
} from '@where2open/contracts';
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

/** Where downloads are fetched from. A plain link keeps the browser's own save dialog and the session cookie. */
export const apiBase = BASE;
const TIMEOUT_MS = 20_000;

export async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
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
      credentials: 'include',
    });
    const payload: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const err = (payload as { error?: { code?: string; message?: string } } | null)?.error;
      throw new ApiRequestError(
        err?.code ?? 'request_failed',
        err?.message ?? `The server answered ${res.status}.`,
        res.status,
      );
    }
    return payload as T;
  } catch (e) {
    if (e instanceof ApiRequestError) throw e;
    if (init.signal?.aborted) throw e;
    if ((e as Error).name === 'AbortError')
      throw new ApiRequestError('timeout', 'The request took too long. Please try again.', 0);
    throw new ApiRequestError(
      'network_error',
      'Could not reach the Where2Open server. Check that the API is running.',
      0,
    );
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
  compare: (analysisIds: string[]) =>
    request<ComparisonResult>('/comparisons', { method: 'POST', body: { analysisIds } }),
  explain: (analysisIds: string[], question: string) =>
    request<ExplainResult>('/ai/explain', { method: 'POST', body: { analysisIds, question } }),
  layer: (name: string, params: Record<string, string | number>, signal?: AbortSignal) => {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    return request<LayerCollection>(`/layers/${name}?${qs.toString()}`, { signal });
  },
};

export interface DevMailItem {
  id: string;
  subject: string;
  body: string;
  link: string | null;
  createdAt: string;
}

export interface SessionItem {
  id: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string | null;
  ip: string | null;
}

export const authApi = {
  features: () => request<{ emailDelivery: 'enabled' | 'disabled' }>('/features'),
  me: () => request<{ user: SessionUser }>('/me').then((r) => r.user),
  register: (body: { fullName: string; email: string; password: string; acceptTerms: true }) =>
    request<{ status: string }>('/auth/register', { method: 'POST', body }),
  verifyEmail: (token: string) =>
    request<{ status: string }>('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: (email: string) =>
    request<{ status: string }>('/auth/resend-verification', { method: 'POST', body: { email } }),
  login: (body: { email: string; password: string }) =>
    request<{ user: SessionUser }>('/auth/login', { method: 'POST', body }).then((r) => r.user),
  logout: () => request<null>('/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<{ status: string }>('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token: string, password: string) =>
    request<{ status: string }>('/auth/reset-password', { method: 'POST', body: { token, password } }),
  onboarding: (body: { language: 'en' | 'km'; businessInterests: string[] }) =>
    request<{ user: SessionUser }>('/me/onboarding', { method: 'POST', body }).then((r) => r.user),
  updateProfile: (body: { fullName: string; language?: 'en' | 'km' }) =>
    request<{ user: SessionUser }>('/me/profile', { method: 'PUT', body }).then((r) => r.user),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<null>('/me/password', { method: 'POST', body }),
  sessions: () => request<{ items: SessionItem[] }>('/me/sessions').then((r) => r.items),
  revokeSession: (id: string) => request<null>(`/me/sessions/${id}`, { method: 'DELETE' }),
  devInbox: (email: string) =>
    request<{ items: DevMailItem[] }>(`/dev/inbox?email=${encodeURIComponent(email)}`).then((r) => r.items),
};

export const billingApi = {
  subscription: () => request<SubscriptionView>('/me/subscription'),
  requestUpgrade: (body: { planCode: 'business' | 'enterprise'; message?: string }) =>
    request<UpgradeRequestView>('/me/upgrade-requests', { method: 'POST', body }),
  cancelRequest: (id: string) => request<null>(`/me/upgrade-requests/${id}`, { method: 'DELETE' }),
  adminRequests: (status: 'pending' | 'approved' | 'rejected' | 'cancelled' = 'pending') =>
    request<{ items: AdminUpgradeRequestView[] }>(`/admin/upgrade-requests?status=${status}`).then((r) => r.items),
  approve: (id: string, body: { expiresAt: string; note?: string }) =>
    request<null>(`/admin/upgrade-requests/${id}/approve`, { method: 'POST', body }),
  reject: (id: string, note: string) =>
    request<null>(`/admin/upgrade-requests/${id}/reject`, { method: 'POST', body: { note } }),
};

export const runsApi = {
  list: (params: { status?: string; q?: string; sort?: string; businessTypeId?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<{ items: RunView[] }>(`/analysis-runs${qs ? `?${qs}` : ''}`).then((r) => r.items);
  },
  get: (id: string) => request<RunView>(`/analysis-runs/${id}`),
  create: (body: { name: string; businessTypeId: string; businessId?: string }) =>
    request<RunView>('/analysis-runs', { method: 'POST', body }),
  update: (id: string, body: { name?: string; step?: number; inputs?: DraftInputs }) =>
    request<RunView>(`/analysis-runs/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => request<null>(`/analysis-runs/${id}`, { method: 'DELETE' }),
  businesses: () => request<{ items: BusinessView[] }>('/businesses').then((r) => r.items),
  areas: () => request<AreasView>('/areas'),
};

export const coverageApi = {
  coverage: (params: { districtId?: string; businessTypeId?: string }) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<CoverageView>(`/coverage${qs ? `?${qs}` : ''}`);
  },
  candidates: (params: { districtId?: string }) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<CandidateSummary>(`/candidates/preview${qs ? `?${qs}` : ''}`);
  },
  waitlist: () => request<WaitlistView>('/me/waitlist').then((r) => r.cityCodes),
  joinWaitlist: (cityCode: string) =>
    request<WaitlistView>('/me/waitlist', { method: 'POST', body: { cityCode } }).then((r) => r.cityCodes),
  leaveWaitlist: (cityCode: string) => request<null>(`/me/waitlist/${cityCode}`, { method: 'DELETE' }),
};

export const runsActionsApi = {
  generate: (id: string) => request<RunView>(`/analysis-runs/${id}/generate`, { method: 'POST' }),
  cancel: (id: string) => request<RunView>(`/analysis-runs/${id}/cancel`, { method: 'POST' }),
  duplicate: (id: string) => request<RunView>(`/analysis-runs/${id}/duplicate`, { method: 'POST' }),
  results: (id: string) => request<RunResultsView>(`/analysis-runs/${id}/results`),
};

export const notificationsApi = {
  list: () => request<{ items: NotificationView[]; unread: number }>('/me/notifications'),
  unread: () => request<{ unread: number }>('/me/notifications/unread-count').then((r) => r.unread),
  markRead: (ids?: string[]) => request<null>('/me/notifications/read', { method: 'POST', body: ids ? { ids } : {} }),
};

export const dashboardApi = {
  summary: () => request<RunsSummaryView>('/analysis-runs/summary'),
  archive: (id: string) => request<RunView>(`/analysis-runs/${id}/archive`, { method: 'POST' }),
  restore: (id: string) => request<RunView>(`/analysis-runs/${id}/restore`, { method: 'POST' }),
  rerun: (id: string) => request<RunView>(`/analysis-runs/${id}/rerun`, { method: 'POST' }),
  evaluate: (body: {
    name: string;
    businessTypeId: string;
    businessId?: string;
    lng: number;
    lat: number;
    radiusM?: number;
    districtId?: string;
  }) => request<RunView>('/analysis-runs/evaluate', { method: 'POST', body }),
  analysis: (id: string) => request<AnalysisResult>(`/analyses/${id}`),
};

export const resultsApi = {
  cells: (id: string) => request<RunCellsView>(`/analysis-runs/${id}/cells`),
  details: (id: string, cellIndex: number) =>
    request<{ analysisId: string }>(`/analysis-runs/${id}/details`, { method: 'POST', body: { cellIndex } }),
  catchments: (analysisId: string) =>
    request<{ items: CatchmentView[] }>(`/analyses/${analysisId}/catchments`).then((r) => r.items),
  saved: (analysisId: string) => request<SavedSiteView>(`/analyses/${analysisId}/saved`),
  save: (analysisId: string, note: string) =>
    request<SavedSiteView>(`/analyses/${analysisId}/save`, { method: 'PUT', body: note.trim() ? { note } : {} }),
  unsave: (analysisId: string) => request<null>(`/analyses/${analysisId}/save`, { method: 'DELETE' }),
};

export const compareApi = {
  preview: (analysisIds: string[]) =>
    request<ComparisonResult>('/me/comparisons/preview', { method: 'POST', body: { analysisIds } }),
  create: (body: { analysisIds: string[]; name?: string; preferredAnalysisId?: string }) =>
    request<ComparisonResult>('/me/comparisons', { method: 'POST', body }),
  list: () => request<{ items: MyComparisonSummary[] }>('/me/comparisons').then((r) => r.items),
  get: (id: string) => request<ComparisonResult>(`/me/comparisons/${id}`),
  update: (id: string, body: { name?: string; preferredAnalysisId?: string | null }) =>
    request<ComparisonResult>(`/me/comparisons/${id}`, { method: 'PUT', body }),
  remove: (id: string) => request<null>(`/me/comparisons/${id}`, { method: 'DELETE' }),
};

export const advisorApi = {
  ask: (body: { analysisIds: string[]; question: string; runId?: string }) =>
    request<ExplainResult>('/me/advisor', { method: 'POST', body }),
};

export const savedApi = {
  list: () => request<{ items: SavedItemView[] }>('/me/saved').then((r) => r.items),
};

export const reportsApi = {
  create: (runId: string) => request<ReportSummary>(`/analysis-runs/${runId}/reports`, { method: 'POST' }),
  listForRun: (runId: string) =>
    request<{ items: ReportSummary[] }>(`/analysis-runs/${runId}/reports`).then((r) => r.items),
  list: () => request<{ items: ReportSummary[] }>('/me/reports').then((r) => r.items),
  get: (id: string) => request<ReportData>(`/reports/${id}`),
  remove: (id: string) => request<null>(`/reports/${id}`, { method: 'DELETE' }),
  createShare: (id: string) => request<CreatedShare>(`/reports/${id}/shares`, { method: 'POST' }),
  shares: (id: string) => request<{ items: ReportShareView[] }>(`/reports/${id}/shares`).then((r) => r.items),
  revokeShare: (id: string, shareId: string) => request<null>(`/reports/${id}/shares/${shareId}`, { method: 'DELETE' }),
  shared: (token: string) => request<SharedReportView>(`/shared/${encodeURIComponent(token)}`),
  pdfUrl: (id: string) => `${apiBase}/reports/${id}/pdf`,
  csvUrl: (id: string) => `${apiBase}/reports/${id}/csv`,
  sharedPdfUrl: (token: string) => `${apiBase}/shared/${encodeURIComponent(token)}/pdf`,
};

export const adminApi = {
  overview: () => request<AdminOverview>('/admin/overview'),
  users: (params: { q?: string; role?: string; status?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)]),
    ).toString();
    return request<{ items: AdminUserRow[]; total: number }>(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  user: (id: string) => request<AdminUserDetail>(`/admin/users/${id}`),
  setActive: (id: string, body: { active: boolean; reason?: string }) =>
    request<null>(`/admin/users/${id}/active`, { method: 'POST', body }),
  setRole: (id: string, role: UserRole) => request<null>(`/admin/users/${id}/role`, { method: 'POST', body: { role } }),
  plans: () => request<{ items: AdminPlanRow[] }>('/admin/plans').then((r) => r.items),
  setQuota: (code: string, monthlyAnalysisQuota: number | null) =>
    request<null>(`/admin/plans/${code}/quota`, { method: 'PUT', body: { monthlyAnalysisQuota } }),
  usage: () => request<{ items: AdminUsageRow[] }>('/admin/usage').then((r) => r.items),
  jobs: (filter: 'active' | 'failed' | 'recent') =>
    request<{ items: AdminJobRow[] }>(`/admin/jobs?filter=${filter}`).then((r) => r.items),
  cancelJob: (id: string) => request<null>(`/admin/jobs/${id}/cancel`, { method: 'POST' }),
  audit: (action?: string) =>
    request<{ items: AuditEventView[] }>(`/admin/audit${action ? `?action=${encodeURIComponent(action)}` : ''}`).then(
      (r) => r.items,
    ),
  support: (status?: SupportStatus, kind?: SupportKind) => {
    const qs = new URLSearchParams(Object.entries({ status, kind }).filter(([, v]) => v) as [string, string][]).toString();
    return request<{ items: AdminSupportMessageView[] }>(`/admin/support${qs ? `?${qs}` : ''}`).then((r) => r.items);
  },
  updateSupport: (id: string, body: { status: SupportStatus; adminNote?: string }) =>
    request<null>(`/admin/support/${id}`, { method: 'POST', body }),
};

export const supportApi = {
  send: (body: CreateSupportMessage) => request<SupportMessageView>('/me/support', { method: 'POST', body }),
  mine: () => request<{ items: SupportMessageView[] }>('/me/support').then((r) => r.items),
};

export const accountApi = {
  requestEmailChange: (body: { newEmail: string; password: string }) =>
    request<{ status: string }>('/me/email-change', { method: 'POST', body }),
  confirmEmailChange: (token: string) =>
    request<{ status: string }>('/auth/confirm-email-change', { method: 'POST', body: { token } }),
  exportUrl: () => `${apiBase}/me/export`,
  deleteAccount: (password: string) =>
    request<null>('/me/delete', { method: 'POST', body: { password, confirm: 'DELETE' } }),
};
