import { DEFAULT_RADIUS_M, isSupportedRadius, SUPPORTED_RADII_M } from '@where2open/scoring';
import { z } from 'zod';

/**
 * Zod compiles faster parsers with new Function. A browser page with a strict Content-Security-Policy refuses that and
 * reports a violation on every page, so the browser uses the plain parser. The server keeps the fast one.
 */
if ('window' in globalThis) z.config({ jitless: true });

export const analysisIdSchema = z.string().uuid();

export const createAnalysisSchema = z.object({
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
  radiusM: z
    .number()
    .default(DEFAULT_RADIUS_M)
    .refine(isSupportedRadius, { message: `radiusM must be one of ${SUPPORTED_RADII_M.join(', ')} (metres)` }),
  businessTypeId: z.string().trim().min(1).max(100),
  weights: z.unknown().optional(),
});

export type CreateAnalysisRequest = z.infer<typeof createAnalysisSchema>;

export const ANALYST_QUESTION_MAX = 500;

export const analystQuestionSchema = z.string().trim().min(1).max(ANALYST_QUESTION_MAX);

const uniqueIds = (ids: string[]) => new Set(ids).size === ids.length;

export const analystRequestSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(1).max(4).refine(uniqueIds, 'analysisIds must be unique'),
  question: analystQuestionSchema,
});

export type AnalystRequest = z.infer<typeof analystRequestSchema>;

export const createComparisonSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(2).max(4).refine(uniqueIds, 'analysisIds must be unique'),
  name: z.string().trim().min(1).max(200).optional(),
});

export type CreateComparisonRequest = z.infer<typeof createComparisonSchema>;

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const emailSchema = z.string().trim().toLowerCase().email().max(255);
export const passwordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

export const registerSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true),
});

export type RegisterRequest = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX),
});

export type LoginRequest = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const tokenSchema = z.string().trim().min(20).max(200);

export const verifyEmailSchema = z.object({ token: tokenSchema });

export const resetPasswordSchema = z.object({ token: tokenSchema, password: passwordSchema });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: passwordSchema,
});

export const LANGUAGES = ['en', 'km'] as const;

export const onboardingSchema = z.object({
  language: z.enum(LANGUAGES),
  businessInterests: z.array(z.string().trim().min(1).max(100)).max(10),
});

export type OnboardingRequest = z.infer<typeof onboardingSchema>;

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  language: z.enum(LANGUAGES).optional(),
});

export const USER_ROLES = ['user', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean;
  onboarded: boolean;
  language: 'en' | 'km';
}

export const REQUESTABLE_PLANS = ['business', 'enterprise'] as const;

export const createUpgradeRequestSchema = z.object({
  planCode: z.enum(REQUESTABLE_PLANS),
  message: z.string().trim().max(500).optional(),
});

export const approveUpgradeRequestSchema = z.object({
  expiresAt: z.coerce.date(),
  note: z.string().trim().max(500).optional(),
});

export const rejectUpgradeRequestSchema = z.object({
  note: z.string().trim().min(1).max(500),
});

export interface PlanSummary {
  code: string;
  name: string;
  monthlyAnalysisQuota: number | null;
  features: string[];
  requestable: boolean;
}

export interface UsageSummary {
  used: number;
  quota: number | null;
  remaining: number | null;
  periodStart: string;
  periodEnd: string;
}

export interface UpgradeRequestView {
  id: string;
  planCode: string;
  planName: string;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface SubscriptionView {
  plan: PlanSummary;
  status: 'active' | 'expired';
  expiresAt: string | null;
  usage: UsageSummary;
  pendingRequest: UpgradeRequestView | null;
  requests: UpgradeRequestView[];
}

export interface AdminUpgradeRequestView extends UpgradeRequestView {
  user: { id: string; email: string; fullName: string };
  currentPlanCode: string;
}

export const SUPPORTED_CITIES = ['phnom-penh'] as const;
export const CURRENCIES = ['USD', 'KHR'] as const;
export const WIZARD_STEPS = 6;
export const MAX_DRAFTS = 50;

export const targetCustomersSchema = z.array(z.string().trim().min(1).max(60)).max(8);

const money = z.number().finite().nonnegative().max(1_000_000_000);

export const budgetSchema = z
  .object({
    min: money.optional(),
    max: money.optional(),
    currency: z.enum(CURRENCIES).default('USD'),
  })
  .refine((b) => b.min === undefined || b.max === undefined || b.min <= b.max, {
    message: 'min must not be above max',
    path: ['max'],
  });

export const areaSchema = z.object({
  city: z.enum(SUPPORTED_CITIES),
  districtId: z.string().uuid().optional(),
});

export const preferencesSchema = z.object({
  radiusM: z.number().refine(isSupportedRadius, { message: 'unsupported radius' }).optional(),
  note: z.string().trim().max(500).optional(),
});

export const existingLocationSchema = z.object({
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
});

export const draftInputsSchema = z
  .object({
    targetCustomers: targetCustomersSchema,
    budget: budgetSchema,
    area: areaSchema,
    preferences: preferencesSchema,
    existingLocation: existingLocationSchema,
  })
  .partial();

export type DraftInputs = z.infer<typeof draftInputsSchema>;

export const createRunSchema = z.object({
  name: z.string().trim().min(1).max(150),
  businessTypeId: z.string().trim().min(1).max(100),
  businessId: z.string().uuid().optional(),
});

export const updateRunSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    step: z.number().int().min(1).max(WIZARD_STEPS).optional(),
    inputs: draftInputsSchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.step !== undefined || v.inputs !== undefined, { message: 'nothing to update' });

export const RUN_STATUSES = ['draft', 'queued', 'running', 'done', 'failed', 'archived', 'cancelled'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_KINDS = ['search', 'evaluate'] as const;
export type RunKind = (typeof RUN_KINDS)[number];

export interface RunView {
  id: string;
  name: string;
  kind: RunKind;
  status: RunStatus;
  step: number;
  businessId: string;
  businessTypeId: string;
  businessTypeName: string;
  inputs: DraftInputs;
  bestScore: number | null;
  stage: RunStage | null;
  progress: number;
  errorCode: string | null;
  summary: RunSummary;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface BusinessView {
  id: string;
  name: string;
  businessTypeId: string;
  businessTypeName: string;
}

export interface AreaOption {
  id: string;
  name: string;
}

export interface ComingSoonCity {
  code: string;
  name: string;
}

export interface AreasView {
  city: AreaOption;
  districts: AreaOption[];
  comingSoon: ComingSoonCity[];
}

export const COMING_SOON_CITIES = [
  { code: 'siem-reap', name: 'Siem Reap' },
  { code: 'battambang', name: 'Battambang' },
  { code: 'sihanoukville', name: 'Sihanoukville' },
] as const;

export const waitlistSchema = z.object({
  cityCode: z.enum(COMING_SOON_CITIES.map((c) => c.code) as [string, ...string[]]),
});

export const coverageQuerySchema = z.object({
  districtId: z.string().uuid().optional(),
  businessTypeId: z.string().trim().min(1).max(100).optional(),
});

export const MIN_CELL_M = 100;
export const MAX_CELL_M = 1000;
export const DEFAULT_CELL_M = 250;

export const candidateQuerySchema = z.object({
  districtId: z.string().uuid().optional(),
  cellM: z.coerce.number().int().min(MIN_CELL_M).max(MAX_CELL_M).default(DEFAULT_CELL_M),
});

export type CoverageLevel = 'high' | 'medium' | 'low';
export type CoverageStatus = 'ok' | 'thin' | 'missing';
export type CoverageKey = 'places' | 'roads' | 'population' | 'water' | 'competitors';

export interface CoverageDataset {
  key: CoverageKey;
  status: CoverageStatus;
  count: number;
  unit: 'places' | 'km' | 'people' | 'bodies';
  retrievedAt: string | null;
  licence: string | null;
}

export interface CoverageView {
  area: { id: string | null; name: string; areaKm2: number };
  level: CoverageLevel;
  datasets: CoverageDataset[];
  missing: CoverageKey[];
  notes: ('stale' | 'major_roads_only')[];
}

export interface CandidateSummary {
  cellM: number;
  accessM: number;
  total: number;
  water: number;
  noRoad: number;
  kept: number;
  waterChecked: boolean;
}

export interface WaitlistView {
  cityCodes: string[];
}


export const RUN_STAGES = ['grid', 'evidence', 'score', 'rank', 'details'] as const;
export type RunStage = (typeof RUN_STAGES)[number];

export const TOP_SITES = 10;
export const MIN_SITE_SPACING_M = 500;

export interface ExistingSummary {
  analysisId: string;
  score: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  khan: string | null;
  residents: number | null;
  competitors: number | null;
  competitorsPer10k: number | null;
  strengths: string[];
  weaknesses: string[];
  betterAlternatives: number;
  bestAlternativeScore: number | null;
}

export interface RunSummary {
  existing?: ExistingSummary;
  archivedFrom?: RunStatus;
  cells?: { total: number; water: number; noRoad: number; kept: number; scored: number; dropped: number };
  top?: number;
  radiusM?: number;
  weights?: Record<string, number>;
  coverage?: CoverageLevel;
  datasets?: string[];
}

export interface RunSite {
  rank: number;
  analysisId: string;
  lng: number;
  lat: number;
  score: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  khan: string | null;
  strengths: string[];
  weaknesses: string[];
  factors: Record<string, number | null>;
}

export interface RunResultsView {
  run: RunView;
  sites: RunSite[];
  existing: (ExistingSummary & { lng: number; lat: number }) | null;
}

export interface RunsSummaryView {
  total: number;
  byStatus: Record<RunStatus, number>;
}

export const evaluateRunSchema = z.object({
  name: z.string().trim().min(1).max(150),
  businessTypeId: z.string().trim().min(1).max(100),
  businessId: z.string().uuid().optional(),
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
  radiusM: z.number().refine(isSupportedRadius, { message: 'unsupported radius' }).optional(),
  districtId: z.string().uuid().optional(),
});

export const NOTIFICATION_TYPES = ['run_done', 'run_failed', 'run_cancelled', 'quota_80', 'quota_100'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationView {
  id: string;
  type: NotificationType;
  runId: string | null;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export const markReadSchema = z.object({ ids: z.array(z.string().uuid()).max(100).optional() });

/** Every scored cell of a run in one compact array: [index, lng, lat, population, target, competition, accessibility, facilities]. */
export type RunCellRow = [number, number, number, number | null, number | null, number | null, number | null, number | null];

export interface RunCellsView {
  radiusM: number;
  weights: Record<string, number>;
  cells: RunCellRow[];
}

export const MAX_EXTRA_DETAILS = 25;

export const runDetailsSchema = z.object({ cellIndex: z.number().int().min(0).max(1_000_000) });

export const saveSiteSchema = z.object({ note: z.string().trim().max(2000).optional() });

export interface SavedSiteView {
  saved: boolean;
  note: string | null;
}

export interface CatchmentView {
  radiusM: number;
  residents: number | null;
  competitors: number | null;
  competitorsPer10k: number | null;
  magnets: number | null;
  facilities: number | null;
  busStops: number | null;
  roadKm: number | null;
}

const uniqueIdList = (ids: string[]) => new Set(ids).size === ids.length;

export const MAX_COMPARE = 3;

const myComparisonBase = z.object({
  analysisIds: z.array(analysisIdSchema).min(2).max(MAX_COMPARE).refine(uniqueIdList, 'analysisIds must be unique'),
  name: z.string().trim().min(1).max(200).optional(),
  preferredAnalysisId: analysisIdSchema.optional(),
});

export const createMyComparisonSchema = myComparisonBase.refine(
  (v) => v.preferredAnalysisId === undefined || v.analysisIds.includes(v.preferredAnalysisId),
  { message: 'preferredAnalysisId must be one of the compared sites', path: ['preferredAnalysisId'] },
);

export const previewComparisonSchema = myComparisonBase.pick({ analysisIds: true });

export const updateMyComparisonSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    preferredAnalysisId: analysisIdSchema.nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.preferredAnalysisId !== undefined, { message: 'nothing to update' });

export const advisorRequestSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(1).max(MAX_COMPARE).refine(uniqueIdList, 'analysisIds must be unique'),
  question: analystQuestionSchema,
  runId: analysisIdSchema.optional(),
});

export interface MyComparisonSummary {
  id: string;
  name: string | null;
  createdAt: string;
  preferredAnalysisId: string | null;
  siteCount: number;
  scores: Array<number | null>;
}

export interface SavedItemView {
  analysisId: string;
  runId: string;
  runName: string;
  rank: number | null;
  label: string | null;
  businessType: string;
  khan: string | null;
  lng: number;
  lat: number;
  score: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  note: string | null;
  savedAt: string;
}

export const REPORT_SCHEMA_VERSION = 1;
export const MAX_REPORTS_PER_RUN = 20;
export const MAX_SHARES_PER_REPORT = 5;

export interface ReportFactor {
  key: string;
  score: number | null;
  weight: number;
  effectiveWeight: number;
  status: 'ok' | 'missing';
  evidence: string;
}

export interface ReportPlace {
  name: string | null;
  distanceM: number;
}

export interface ReportSite {
  /** 0 is the owner's own location in an evaluation; 1 and up are the best sites found. */
  rank: number;
  label: string;
  khan: string | null;
  lng: number;
  lat: number;
  score: number | null;
  confidence: 'high' | 'medium' | 'low';
  confidenceReason: string;
  factors: ReportFactor[];
  strengths: string[];
  weaknesses: string[];
  competitors: ReportPlace[];
  magnets: ReportPlace[];
  catchments: CatchmentView[];
  warnings: Array<{ code: string; message: string }>;
}

export interface ReportSource {
  dataset: string;
  source: string;
  version: string | null;
  licence: string | null;
  retrievedAt: string;
  limitations: string | null;
}

export interface ReportData {
  schema: number;
  generatedAt: string;
  version: number;
  title: string;
  business: { name: string; type: string };
  run: {
    id: string;
    name: string;
    kind: RunKind;
    radiusM: number | null;
    district: string | null;
    city: string;
    createdAt: string;
    completedAt: string | null;
    weights: Record<string, number> | null;
    coverage: CoverageLevel | null;
    cells: RunSummary['cells'] | null;
  };
  /** Only for an evaluation: the owner's own location, scored like the other sites. */
  yourLocation: ReportSite | null;
  existing: Omit<ExistingSummary, 'analysisId' | 'strengths' | 'weaknesses'> | null;
  sites: ReportSite[];
  sources: ReportSource[];
  limitations: string[];
}

export interface ReportSummary {
  id: string;
  runId: string;
  runName: string;
  version: number;
  title: string;
  createdAt: string;
  siteCount: number;
  activeShares: number;
}

export interface ReportShareView {
  id: string;
  createdAt: string;
  revokedAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
}

export interface CreatedShare {
  id: string;
  token: string;
  path: string;
}

export interface SharedReportView {
  report: ReportData;
  sharedBy: string;
  sharedAt: string;
}

export const emailChangeSchema = z.object({ newEmail: emailSchema, password: z.string().min(1).max(PASSWORD_MAX) });

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(PASSWORD_MAX),
  confirm: z.literal('DELETE'),
});

export const SUPPORT_KINDS = ['contact', 'data_error', 'feedback'] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

export const SUPPORT_STATUSES = ['open', 'in_progress', 'resolved', 'dismissed'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const supportContextSchema = z
  .object({
    runId: analysisIdSchema.optional(),
    analysisId: analysisIdSchema.optional(),
    page: z.string().trim().max(200).optional(),
    place: z.string().trim().max(200).optional(),
  })
  .strict();

export const createSupportMessageSchema = z.object({
  kind: z.enum(SUPPORT_KINDS),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(4000),
  rating: z.number().int().min(1).max(5).optional(),
  context: supportContextSchema.optional(),
});

export type CreateSupportMessage = z.infer<typeof createSupportMessageSchema>;

export const updateSupportMessageSchema = z.object({
  status: z.enum(SUPPORT_STATUSES),
  adminNote: z.string().trim().max(1000).optional(),
});

export interface SupportMessageView {
  id: string;
  kind: SupportKind;
  subject: string;
  message: string;
  rating: number | null;
  context: Record<string, unknown>;
  status: SupportStatus;
  adminNote: string | null;
  createdAt: string;
  handledAt: string | null;
}

export interface AdminSupportMessageView extends SupportMessageView {
  user: { id: string; email: string; fullName: string };
}

export const setUserActiveSchema = z.object({ active: z.boolean(), reason: z.string().trim().max(300).optional() });

export const setUserRoleSchema = z.object({ role: z.enum(USER_ROLES) });

export const updatePlanQuotaSchema = z.object({
  monthlyAnalysisQuota: z.number().int().min(0).max(100000).nullable(),
});

export interface AdminOverview {
  users: { total: number; active: number; suspended: number; newThisWeek: number };
  pendingUpgrades: number;
  openSupport: number;
  runs: { queued: number; running: number; failedLast7d: number; doneLast7d: number };
}

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
  planCode: string;
  createdAt: string;
  lastSeenAt: string | null;
  runCount: number;
}

export interface AdminUserDetail extends AdminUserRow {
  planExpiresAt: string | null;
  usedThisMonth: number;
  quota: number | null;
  activeSessions: number;
  recentRuns: { id: string; name: string; status: string; createdAt: string }[];
  recentEvents: { type: string; createdAt: string }[];
}

export interface AdminPlanRow {
  code: string;
  name: string;
  monthlyAnalysisQuota: number | null;
  activeSubscribers: number;
}

export interface AdminUsageRow {
  userId: string;
  email: string;
  fullName: string;
  planCode: string;
  used: number;
  quota: number | null;
}

export interface AdminJobRow {
  id: string;
  name: string;
  kind: string;
  status: string;
  stage: string | null;
  progress: number;
  attempts: number;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  heartbeatAt: string | null;
  user: { id: string; email: string };
}

export interface AuditEventView {
  id: string;
  actorEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}
