import type {
  DateFormat,
  DemoAccountsResponse,
  DemoLeaveReason,
  NotificationPreferences,
  NumberFormat,
  PendingEmailChange,
  SecurityEventView,
  Theme,
  AdminJobRow,
  AdminOverview,
  AdminBusinessTypeRow,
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
  SiteInsightView,
  SangkatListView,
  SangkatDetailView,
  KhanSummaryView,
  CandidateSummary,
  CoverageView,
  CreateFeedback,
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
  TrashedRunView,
  SavedItemView,
  SavedSiteView,
  SessionUser,
  SharedReportView,
  SubscriptionView,
  PaymentStatus,
  PaymentView,
  PlanSummary,
  SubscriptionHistoryItem,
  SubscriptionState,
  SubscriptionTimelineEvent,
  UpgradeRequestView,
  WaitlistView,
  createUpgradeRequestSchema,
} from '@where2open/contracts';
import type { z } from 'zod';
import type {
  AnalysisResult,
  BusinessType,
  ComparisonResult,
  DatasetInfo,
  ExplainResult,
  LayerCollection,
  PlaceSearch,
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
  init: { method?: string; body?: unknown; signal?: AbortSignal; keepalive?: boolean } = {},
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
      keepalive: init.keepalive,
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
  placeSearch: (q: string, signal?: AbortSignal) =>
    request<PlaceSearch>(`/places/search?${new URLSearchParams({ q, limit: '6' }).toString()}`, { signal }),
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
  features: () => request<{ emailDelivery: 'enabled' | 'disabled'; demo: boolean }>('/features'),
  demoAccounts: () => request<DemoAccountsResponse>('/auth/demo/accounts'),
  demoLogin: (account?: string) =>
    request<{ user: SessionUser }>('/auth/demo', { method: 'POST', body: account ? { account } : undefined }).then((r) => r.user),
  demoLeave: (reason: DemoLeaveReason) =>
    request<null>('/auth/demo/leave', { method: 'POST', body: { reason }, keepalive: true }),
  demoStay: () => request<null>('/auth/demo/stay', { method: 'POST' }),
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
  updateProfile: (body: { fullName: string; language?: 'en' | 'km'; timezone?: string }) =>
    request<{ user: SessionUser }>('/me/profile', { method: 'PUT', body }).then((r) => r.user),
  updatePreferences: (body: { dateFormat?: DateFormat; numberFormat?: NumberFormat; theme?: Theme; timezone?: string }) =>
    request<{ user: SessionUser }>('/me/preferences', { method: 'PUT', body }).then((r) => r.user),
  securityActivity: () =>
    request<{ items: SecurityEventView[] }>('/me/security-activity').then((r) => r.items),
  revokeOtherSessions: () => request<{ revoked: number }>('/me/sessions/revoke-others', { method: 'POST' }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<null>('/me/password', { method: 'POST', body }),
  sessions: () => request<{ items: SessionItem[] }>('/me/sessions').then((r) => r.items),
  revokeSession: (id: string) => request<null>(`/me/sessions/${id}`, { method: 'DELETE' }),
  devInbox: (email: string) =>
    request<{ items: DevMailItem[] }>(`/dev/inbox?email=${encodeURIComponent(email)}`).then((r) => r.items),
};

export interface AdminRequestQuery {
  status?: string;
  type?: string;
  plan?: string;
  q?: string;
  assigned?: 'me' | 'none';
  sort?: 'newest' | 'oldest';
  page?: number;
  pageSize?: number;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminSubscriptionRow {
  id: string;
  user: { id: string; email: string; fullName: string };
  planCode: string;
  planName: string;
  status: SubscriptionState;
  billingPeriod: 'monthly' | 'yearly' | null;
  startsAt: string;
  expiresAt: string | null;
  agreedPrice: number | null;
  currency: string | null;
  paymentStatus: PaymentStatus;
  cancelAtPeriodEnd: boolean;
}

export interface AdminSubscriptionOverview {
  activePaid: number;
  free: number;
  business: number;
  enterprise: number;
  monthly: number;
  yearly: number;
  pendingRequests: number;
  awaitingPayment: number;
  expiringSoon: number;
}

export interface RequestDetail {
  request: UpgradeRequestView;
  timeline: SubscriptionTimelineEvent[];
  payments: PaymentView[];
}

const query = (params: object) => {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  return qs ? `?${qs}` : '';
};

const post = (path: string, body: object) => request<null>(path, { method: 'POST', body });

export const billingApi = {
  subscription: () => request<SubscriptionView>('/me/subscription'),
  plans: () => request<{ items: PlanSummary[] }>('/plans').then((r) => r.items),
  history: () => request<{ items: SubscriptionHistoryItem[] }>('/me/subscription/history').then((r) => r.items),
  payments: () => request<{ items: PaymentView[] }>('/me/payments').then((r) => r.items),
  requestDetail: (id: string) => request<RequestDetail>(`/me/upgrade-requests/${id}`),
  requestUpgrade: (body: z.input<typeof createUpgradeRequestSchema>) =>
    request<UpgradeRequestView>('/me/upgrade-requests', { method: 'POST', body }),
  cancelRequest: (id: string) => request<null>(`/me/upgrade-requests/${id}`, { method: 'DELETE' }),
  setNonRenewal: (cancel: boolean) => request<null>('/me/subscription/non-renewal', { method: 'PUT', body: { cancel } }),
  adminOverview: () => request<AdminSubscriptionOverview>('/admin/subscriptions/overview'),
  adminRequests: (params: AdminRequestQuery = {}) =>
    request<Paged<AdminUpgradeRequestView>>(`/admin/upgrade-requests${query(params)}`),
  adminReview: (id: string, body: object) => post(`/admin/upgrade-requests/${id}/review`, body),
  approve: (id: string, body: object) => post(`/admin/upgrade-requests/${id}/approve`, body),
  activate: (id: string, body: object) => post(`/admin/upgrade-requests/${id}/activate`, body),
  reject: (id: string, note: string) => post(`/admin/upgrade-requests/${id}/reject`, { note }),
  recordPayment: (body: object) => request<PaymentView>('/admin/payments', { method: 'POST', body }),
  verifyPayment: (id: string, body: object) => post(`/admin/payments/${id}/verify`, body),
  adminSubscriptions: (params: object = {}) => request<Paged<AdminSubscriptionRow>>(`/admin/subscriptions${query(params)}`),
  subscriptionAction: (id: string, body: object) => post(`/admin/subscriptions/${id}/action`, body),
  subscriptionEvents: (id: string) =>
    request<{ items: Array<{ id: string; type: string; createdAt: string; data: Record<string, unknown> }> }>(
      `/admin/subscriptions/${id}/events`,
    ).then((r) => r.items),
  planConfig: () => request<{ items: PlanSummary[] }>('/admin/plan-config').then((r) => r.items),
  updatePlan: (code: string, body: object) => request<PlanSummary>(`/admin/plan-config/${code}`, { method: 'PATCH', body }),
};

export const runsApi = {
  list: (params: { status?: string; q?: string; sort?: string; businessTypeId?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<{ items: RunView[] }>(`/analysis-runs${qs ? `?${qs}` : ''}`).then((r) => r.items);
  },
  get: (id: string) => request<RunView>(`/analysis-runs/${id}`),
  create: (body: { name?: string; businessTypeId: string; businessId?: string; description?: string }) =>
    request<RunView>('/analysis-runs', { method: 'POST', body }),
  update: (id: string, body: { name?: string; businessTypeId?: string; step?: number; inputs?: DraftInputs }) =>
    request<RunView>(`/analysis-runs/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => request<null>(`/analysis-runs/${id}`, { method: 'DELETE' }),
  trash: () => request<{ items: TrashedRunView[] }>('/analysis-runs/trash').then((r) => r.items),
  untrash: (id: string) => request<RunView>(`/analysis-runs/${id}/untrash`, { method: 'POST' }),
  purge: (id: string) => request<null>(`/analysis-runs/${id}/permanent`, { method: 'DELETE' }),
  businesses: () => request<{ items: BusinessView[] }>('/businesses').then((r) => r.items),
  areas: () => request<AreasView>('/areas'),
};

export const coverageApi = {
  coverage: (params: { districtIds?: string; sangkatPcodes?: string; businessTypeId?: string }) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<CoverageView>(`/coverage${qs ? `?${qs}` : ''}`);
  },
  candidates: (params: { districtIds?: string; sangkatPcodes?: string }) => {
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
  insight: (analysisId: string) => request<SiteInsightView>(`/analyses/${analysisId}/insight`),
  saved: (analysisId: string) => request<SavedSiteView>(`/analyses/${analysisId}/saved`),
  save: (analysisId: string, note: string) =>
    request<SavedSiteView>(`/analyses/${analysisId}/save`, { method: 'PUT', body: note.trim() ? { note } : {} }),
  unsave: (analysisId: string) => request<null>(`/analyses/${analysisId}/save`, { method: 'DELETE' }),
};

function areaQuery(businessType?: string): string {
  return businessType ? `?${new URLSearchParams({ businessType }).toString()}` : '';
}

export const areasApi = {
  sangkats: (businessType?: string) => request<SangkatListView>(`/sangkats${areaQuery(businessType)}`),
  khans: (businessType?: string) => request<KhanSummaryView>(`/khan-summaries${areaQuery(businessType)}`),
  sangkat: (pcode: string, businessType?: string) =>
    request<SangkatDetailView>(`/sangkats/${encodeURIComponent(pcode)}${areaQuery(businessType)}`),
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

export const feedbackApi = {
  send: (body: CreateFeedback) => request<null>('/feedback', { method: 'POST', body }),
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
  restoreUser: (id: string) => request<null>(`/admin/users/${id}/restore`, { method: 'POST' }),
  setRole: (id: string, role: UserRole) => request<null>(`/admin/users/${id}/role`, { method: 'POST', body: { role } }),
  businessTypes: () => request<{ items: AdminBusinessTypeRow[] }>('/admin/business-types').then((r) => r.items),
  setBusinessTypeActive: (slug: string, body: { active: boolean; note?: string }) =>
    request<null>(`/admin/business-types/${encodeURIComponent(slug)}/active`, { method: 'POST', body }),
  plans: () => request<{ items: AdminPlanRow[] }>('/admin/plans').then((r) => r.items),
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
  pendingEmailChange: () =>
    request<{ pending: PendingEmailChange | null }>('/me/email-change').then((r) => r.pending),
  resendEmailChange: () => request<{ status: string }>('/me/email-change/resend', { method: 'POST' }),
  cancelEmailChange: () => request<null>('/me/email-change', { method: 'DELETE' }),
  notificationPreferences: () =>
    request<{ preferences: NotificationPreferences }>('/me/notifications/preferences').then((r) => r.preferences),
  saveNotificationPreferences: (body: NotificationPreferences) =>
    request<{ preferences: NotificationPreferences }>('/me/notifications/preferences', { method: 'PUT', body }).then(
      (r) => r.preferences,
    ),
  confirmEmailChange: (token: string) =>
    request<{ status: string }>('/auth/confirm-email-change', { method: 'POST', body: { token } }),
  exportUrl: () => `${apiBase}/me/export`,
  deleteAccount: (password: string) =>
    request<null>('/me/delete', { method: 'POST', body: { password, confirm: 'DELETE' } }),
};
