import { DEFAULT_RADIUS_M, isSupportedRadius, SUPPORTED_RADII_M, WISH_KEYS } from '@where2open/scoring';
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
  analysisIds: z.array(analysisIdSchema).min(1).max(5).refine(uniqueIds, 'analysisIds must be unique'),
  question: analystQuestionSchema,
});

export type AnalystRequest = z.infer<typeof analystRequestSchema>;

export const createComparisonSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(2).max(5).refine(uniqueIds, 'analysisIds must be unique'),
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

export const demoLoginSchema = z.object({
  account: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9._-]{0,63}$/)
    .optional(),
});

export const DEMO_LEAVE_REASONS = ['closing', 'hidden'] as const;
export const demoLeaveSchema = z.object({ reason: z.enum(DEMO_LEAVE_REASONS) });
export type DemoLeaveReason = (typeof DEMO_LEAVE_REASONS)[number];

export interface DemoAccount {
  slot: string;
  email: string;
}

export interface DemoAccountsResponse {
  accounts: DemoAccount[];
  total: number;
}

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

export const DEFAULT_TIMEZONE = 'Asia/Phnom_Penh';
export const DATE_FORMATS = ['dmy', 'mdy', 'ymd'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
/** 1,234.5 / 1.234,5 / 1 234,5 */
export const NUMBER_FORMATS = ['comma_dot', 'dot_comma', 'space_comma'] as const;
export type NumberFormat = (typeof NUMBER_FORMATS)[number];

/** Accepts any IANA zone the runtime knows, including aliases such as Asia/Phnom_Penh. */
export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z.string().trim().min(1).max(64).refine(isValidTimezone, { message: 'unknown timezone' });

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  language: z.enum(LANGUAGES).optional(),
  timezone: timezoneSchema.optional(),
});

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const updatePreferencesSchema = z
  .object({
    dateFormat: z.enum(DATE_FORMATS).optional(),
    numberFormat: z.enum(NUMBER_FORMATS).optional(),
    theme: z.enum(THEMES).optional(),
    timezone: timezoneSchema.optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), { message: 'nothing to update' });

export const USER_ROLES = ['user', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean;
  onboarded: boolean;
  isDemo: boolean;
  language: 'en' | 'km';
  timezone: string;
  dateFormat: DateFormat;
  numberFormat: NumberFormat;
  theme: Theme;
}

export const CURRENCIES = ['USD', 'KHR'] as const;

export const PLAN_CODES = ['free', 'business', 'enterprise'] as const;
export const REQUESTABLE_PLANS = PLAN_CODES;
export const BILLING_PERIODS = ['monthly', 'yearly'] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];
export const REQUEST_TYPES = ['upgrade', 'downgrade', 'renewal', 'enterprise_quote'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];
export const REQUEST_STATUSES = [
  'pending',
  'under_review',
  'awaiting_payment',
  'approved',
  'rejected',
  'cancelled',
  'activated',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const OPEN_REQUEST_STATUSES: readonly RequestStatus[] = ['pending', 'under_review', 'awaiting_payment', 'approved'];
export const CANCELLABLE_REQUEST_STATUSES: readonly RequestStatus[] = ['pending', 'under_review', 'awaiting_payment'];
export const PAYMENT_STATUSES = ['not_applicable', 'awaiting_verification', 'paid', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_METHODS = ['bank_transfer', 'cash', 'mobile_wallet', 'other'] as const;
export const SUBSCRIPTION_STATUSES = ['active', 'pending', 'expired', 'cancelled', 'suspended'] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATUSES)[number];

export type UsageState = 'normal' | 'high' | 'critical' | 'exhausted';

/** Normal below 70%, high from 70%, critical from 90%, exhausted at 100%. A null quota is unlimited. */
export function usageState(used: number, quota: number | null): UsageState {
  if (quota === null) return 'normal';
  if (quota <= 0 || used >= quota) return 'exhausted';
  const percent = (used / quota) * 100;
  if (percent >= 90) return 'critical';
  if (percent >= 70) return 'high';
  return 'normal';
}

export interface YearlyPricing {
  effectiveMonthly: number;
  annualSavings: number;
  discountPercent: number;
}

const cents = (value: number) => Math.round(value * 100);

/** Savings are (monthly x 12) - yearly. When the yearly price is not lower there is no discount to show. */
export function yearlyPricing(monthlyPrice: number | null, yearlyPrice: number | null): YearlyPricing | null {
  if (monthlyPrice === null || yearlyPrice === null || monthlyPrice <= 0) return null;
  const full = cents(monthlyPrice) * 12;
  const paid = cents(yearlyPrice);
  if (paid >= full) return null;
  return {
    effectiveMonthly: Math.round(paid / 12) / 100,
    annualSavings: (full - paid) / 100,
    discountPercent: Math.round(((full - paid) / full) * 1000) / 10,
  };
}

const money = z.number().finite().nonnegative().max(1_000_000_000);

export const createUpgradeRequestSchema = z
  .object({
    type: z.enum(REQUEST_TYPES).default('upgrade'),
    planCode: z.enum(PLAN_CODES),
    billingPeriod: z.enum(BILLING_PERIODS).optional(),
    organization: z.string().trim().max(150).optional(),
    expectedUsage: z.number().int().min(0).max(100000).optional(),
    userCount: z.number().int().min(1).max(100000).optional(),
    message: z.string().trim().max(500).optional(),
    requirements: z.string().trim().max(1000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === 'enterprise_quote' && value.planCode !== 'enterprise') {
      ctx.addIssue({ code: 'custom', path: ['planCode'], message: 'A quotation is for the Enterprise plan.' });
    }
    if (value.type === 'downgrade' && value.planCode === 'enterprise') {
      ctx.addIssue({ code: 'custom', path: ['planCode'], message: 'A downgrade must go to a smaller plan.' });
    }
    if (value.planCode === 'business' && (value.type === 'upgrade' || value.type === 'renewal') && !value.billingPeriod) {
      ctx.addIssue({ code: 'custom', path: ['billingPeriod'], message: 'Choose monthly or yearly billing.' });
    }
    if (value.type === 'enterprise_quote' && !value.message && !value.requirements) {
      ctx.addIssue({ code: 'custom', path: ['requirements'], message: 'Describe what your organisation needs.' });
    }
  });

export type CreateUpgradeRequest = z.infer<typeof createUpgradeRequestSchema>;

export const nonRenewalSchema = z.object({ cancel: z.boolean() });

export const reviewRequestSchema = z.object({
  status: z.enum(['under_review', 'awaiting_payment']),
  assignToMe: z.boolean().optional(),
  internalNote: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(500).optional(),
  agreedPrice: money.optional(),
  currency: z.enum(CURRENCIES).optional(),
  billingPeriod: z.enum(BILLING_PERIODS).optional(),
});

export const approveUpgradeRequestSchema = z.object({
  note: z.string().trim().max(500).optional(),
  agreedPrice: money.optional(),
  currency: z.enum(CURRENCIES).optional(),
  billingPeriod: z.enum(BILLING_PERIODS).optional(),
});

export const activateRequestSchema = z.object({
  expiresAt: z.coerce.date().optional(),
  waivePayment: z.boolean().optional(),
  note: z.string().trim().max(500).optional(),
});

export const rejectUpgradeRequestSchema = z.object({
  note: z.string().trim().min(1).max(500),
});

export const recordPaymentSchema = z.object({
  requestId: z.string().uuid(),
  amount: z.number().finite().positive().max(1_000_000_000),
  currency: z.enum(CURRENCIES),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(100).optional(),
  paidAt: z.coerce.date().optional(),
  note: z.string().trim().max(500).optional(),
});

export const verifyPaymentSchema = z.object({
  outcome: z.enum(['paid', 'failed']),
  note: z.string().trim().max(500).optional(),
});

export const adminSubscriptionActionSchema = z.object({
  action: z.enum(['suspend', 'expire', 'extend', 'reactivate']),
  expiresAt: z.coerce.date().optional(),
  note: z.string().trim().min(1).max(500),
});

export const updatePlanConfigSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(300).nullable(),
    monthlyAnalysisQuota: z.number().int().min(0).max(100000).nullable(),
    maxCompareSites: z.number().int().min(2).max(20).nullable(),
    monthlyPrice: money.nullable(),
    yearlyPrice: money.nullable(),
    currency: z.enum(CURRENCIES).nullable(),
    graceDays: z.number().int().min(0).max(60),
    isRequestable: z.boolean(),
    features: z.array(z.string().trim().min(1).max(80)).max(30),
  })
  .partial();

export interface PlanSummary {
  code: string;
  name: string;
  description: string | null;
  monthlyAnalysisQuota: number | null;
  maxCompareSites: number | null;
  /** What the plan really allows: maxCompareSites, or the default when none is set. */
  compareLimit: number;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  currency: string | null;
  customPricing: boolean;
  yearly: YearlyPricing | null;
  graceDays: number;
  features: string[];
  requestable: boolean;
}

export interface UsageSummary {
  used: number;
  quota: number | null;
  remaining: number | null;
  percent: number | null;
  state: UsageState;
  periodStart: string;
  periodEnd: string;
}

export interface UpgradeRequestView {
  id: string;
  type: RequestType;
  planCode: string;
  planName: string;
  billingPeriod: BillingPeriod | null;
  organization: string | null;
  expectedUsage: number | null;
  userCount: number | null;
  message: string | null;
  requirements: string | null;
  status: RequestStatus;
  decisionNote: string | null;
  agreedPrice: number | null;
  currency: string | null;
  createdAt: string;
  decidedAt: string | null;
  updatedAt: string;
}

export interface PaymentView {
  id: string;
  requestId: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string;
  reference: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface SubscriptionHistoryItem {
  id: string;
  planCode: string;
  planName: string;
  billingPeriod: BillingPeriod | null;
  status: SubscriptionState;
  startsAt: string;
  expiresAt: string | null;
  agreedPrice: number | null;
  currency: string | null;
  paymentStatus: PaymentStatus;
  requestId: string | null;
}

export interface SubscriptionTimelineEvent {
  id: string;
  type: string;
  createdAt: string;
  data: Record<string, unknown>;
}

export interface SubscriptionView {
  plan: PlanSummary;
  status: 'active' | 'expired' | 'suspended';
  startsAt: string;
  expiresAt: string | null;
  renewalDate: string | null;
  billingPeriod: BillingPeriod | null;
  agreedPrice: number | null;
  currency: string | null;
  paymentStatus: PaymentStatus;
  cancelAtPeriodEnd: boolean;
  inGrace: boolean;
  graceEndsAt: string | null;
  lapsed: { status: SubscriptionState; planCode: string; planName: string; endedAt: string | null } | null;
  usage: UsageSummary;
  pendingRequest: UpgradeRequestView | null;
  requests: UpgradeRequestView[];
}

export interface AdminUpgradeRequestView extends UpgradeRequestView {
  user: { id: string; email: string; fullName: string };
  currentPlanCode: string;
  assignedTo: { id: string; fullName: string } | null;
  internalNote: string | null;
  payments: PaymentView[];
}

export const SUPPORTED_CITIES = ['phnom-penh'] as const;
export const WIZARD_STEPS = 6;
export const MAX_DRAFTS = 50;
export const MAX_ACTIVE_RUNS = 5;
export const MAX_QUEUED_RUNS = 40;
export const MAX_SAVED_COMPARISONS = 50;
/** Analyses one account can keep, the Trash included. A permanent delete makes room. */
export const MAX_SAVED_ANALYSES = 10;

export const targetCustomersSchema = z.array(z.string().trim().min(1).max(60)).max(8);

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

export const MAX_DISTRICTS = 20;
export const MAX_SANGKATS = 150;

const districtIdList = z
  .array(z.string().uuid())
  .max(MAX_DISTRICTS)
  .refine((list) => new Set(list).size === list.length, { message: 'districts must not repeat' });
const sangkatList = z
  .array(z.string().trim().min(1).max(20))
  .max(MAX_SANGKATS)
  .refine((list) => new Set(list).size === list.length, { message: 'sangkats must not repeat' });

export const areaSchema = z.object({
  city: z.enum(SUPPORTED_CITIES),
  /** The one-district form saved by older drafts and used by "evaluate my location". */
  districtId: z.string().uuid().optional(),
  /** Districts (khans) to search. None means the whole city. */
  districtIds: districtIdList.optional(),
  /** Narrows a chosen district to these sangkats. A chosen district with none listed is searched whole. */
  sangkatPcodes: sangkatList.optional(),
});

export interface AreaSelection {
  districtIds: string[];
  sangkatPcodes: string[];
}

export function areaSelection(area: { districtId?: string; districtIds?: string[]; sangkatPcodes?: string[] } | null | undefined): AreaSelection {
  const districtIds = area?.districtIds?.length ? area.districtIds : area?.districtId ? [area.districtId] : [];
  return { districtIds: [...districtIds], sangkatPcodes: districtIds.length ? [...(area?.sangkatPcodes ?? [])] : [] };
}

export const preferencesSchema = z.object({
  radiusM: z.number().refine(isSupportedRadius, { message: 'unsupported radius' }).optional(),
  note: z.string().trim().max(500).optional(),
  /** "What matters most": each tick raises one scoring factor. The server turns them into weights that sum to 100. */
  wishes: z
    .array(z.enum(WISH_KEYS))
    .max(WISH_KEYS.length)
    .refine((list) => new Set(list).size === list.length, { message: 'wishes must not repeat' })
    .optional(),
});

export const existingLocationSchema = z.object({
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
});

export const draftInputsSchema = z
  .object({
    targetCustomers: targetCustomersSchema,
    /** One of the target customers, or null. Saved for the owner; it does not change a score. */
    primaryCustomer: z.string().trim().min(1).max(60).nullable(),
    budget: budgetSchema,
    area: areaSchema,
    preferences: preferencesSchema,
    existingLocation: existingLocationSchema,
  })
  .partial();

export type DraftInputs = z.infer<typeof draftInputsSchema>;

export const createRunSchema = z.object({
  name: z.string().trim().max(150).optional(),
  businessTypeId: z.string().trim().min(1).max(100),
  businessId: z.string().uuid().optional(),
  description: z.string().trim().max(1000).optional(),
});

export const updateRunSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    businessTypeId: z.string().trim().min(1).max(100).optional(),
    step: z.number().int().min(1).max(WIZARD_STEPS).optional(),
    inputs: draftInputsSchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.businessTypeId !== undefined || v.step !== undefined || v.inputs !== undefined, { message: 'nothing to update' });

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

/** An analysis in the owner's Trash. */
export interface TrashedRunView extends RunView {
  deletedAt: string;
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
  districts: Array<AreaOption & { code: string }>;
  sangkats: Array<{ pcode: string; name: string; khanCode: string }>;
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

/** Comma-separated lists in a query string. */
const commaList = z
  .string()
  .max(4000)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));

export const coverageQuerySchema = z.object({
  districtId: z.string().uuid().optional(),
  districtIds: commaList.pipe(districtIdList).optional(),
  sangkatPcodes: commaList.pipe(sangkatList).optional(),
  businessTypeId: z.string().trim().min(1).max(100).optional(),
});

export const MIN_CELL_M = 100;
export const MAX_CELL_M = 1000;
export const DEFAULT_CELL_M = 250;

export const candidateQuerySchema = z.object({
  districtId: z.string().uuid().optional(),
  districtIds: commaList.pipe(districtIdList).optional(),
  sangkatPcodes: commaList.pipe(sangkatList).optional(),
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

/** One dataset a run used, exactly as stored with its results (source, licence, version, retrieval date). */
export interface RunProvenanceEntry {
  dataset: string;
  source: string;
  version: string | null;
  licence: string | null;
  retrievedAt: string;
  limitations: string | null;
}

export interface RunResultsView {
  run: RunView;
  sites: RunSite[];
  existing: (ExistingSummary & { lng: number; lat: number }) | null;
  /** The open datasets this run used, from its own stored results. Empty when no site was stored. */
  provenance: RunProvenanceEntry[];
  modelVersion: string | null;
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

export const NOTIFICATION_TYPES = [
  'run_done',
  'run_failed',
  'run_cancelled',
  'quota_70',
  'quota_80',
  'quota_90',
  'quota_100',
  'sub_request_submitted',
  'sub_request_under_review',
  'sub_request_awaiting_payment',
  'sub_request_approved',
  'sub_request_rejected',
  'sub_payment_awaiting_verification',
  'sub_payment_verified',
  'sub_activated',
  'sub_suspended',
  'sub_expired',
  'sub_renewal_approaching',
  'sub_expiring_soon',
  'sub_grace',
] as const;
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

/**
 * Optional in-app notifications, grouped the way the settings page shows them. A type that is in no group, such as
 * sub_suspended, is mandatory: it is always delivered because it affects account access.
 */
export const NOTIFICATION_GROUPS = {
  run_done: ['run_done'],
  run_failed: ['run_failed', 'run_cancelled'],
  quota_70: ['quota_70'],
  quota_90: ['quota_90'],
  quota_100: ['quota_100'],
  sub_requests: [
    'sub_request_submitted',
    'sub_request_under_review',
    'sub_request_awaiting_payment',
    'sub_request_approved',
    'sub_request_rejected',
  ],
  sub_payments: ['sub_payment_awaiting_verification', 'sub_payment_verified'],
  sub_activation: ['sub_activated'],
  sub_renewal: ['sub_renewal_approaching', 'sub_expiring_soon'],
  sub_expiry: ['sub_expired', 'sub_grace'],
} as const satisfies Record<string, readonly NotificationType[]>;
export type NotificationGroup = keyof typeof NOTIFICATION_GROUPS;
export const NOTIFICATION_GROUP_KEYS = Object.keys(NOTIFICATION_GROUPS) as NotificationGroup[];

export type NotificationPreferences = Record<NotificationGroup, boolean>;

export function notificationGroupOf(type: NotificationType): NotificationGroup | null {
  return NOTIFICATION_GROUP_KEYS.find((g) => (NOTIFICATION_GROUPS[g] as readonly string[]).includes(type)) ?? null;
}

/** Every optional group is on until the person turns it off. Unknown or malformed stored values count as on. */
export function resolveNotificationPreferences(stored: unknown): NotificationPreferences {
  const inApp =
    stored && typeof stored === 'object' && 'inApp' in stored && typeof stored.inApp === 'object' && stored.inApp
      ? (stored.inApp as Record<string, unknown>)
      : {};
  return Object.fromEntries(NOTIFICATION_GROUP_KEYS.map((g) => [g, inApp[g] !== false])) as NotificationPreferences;
}

export function isNotificationEnabled(prefs: NotificationPreferences, type: NotificationType): boolean {
  const group = notificationGroupOf(type);
  return group === null || prefs[group];
}

export const notificationPreferencesSchema = z.strictObject(
  Object.fromEntries(NOTIFICATION_GROUP_KEYS.map((g) => [g, z.boolean()])) as Record<NotificationGroup, z.ZodBoolean>,
);

export interface PendingEmailChange {
  newEmail: string;
  expiresAt: string;
}

export const SECURITY_EVENT_TYPES = [
  'login',
  'login_failed',
  'password_changed',
  'password_reset',
  'email_change_requested',
  'email_change_cancelled',
  'email_changed',
  'session_revoked',
  'other_sessions_revoked',
] as const;
export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];

export interface SecurityEventView {
  id: string;
  type: SecurityEventType;
  ip: string | null;
  createdAt: string;
}

/**
 * Every scored cell of a run in one compact array:
 * [index, lng, lat, five factor scores (population, target, competition, accessibility, facilities), total score,
 * residents, competitors, customer places, commercial places, bus stops, major road metres, metres to the nearest
 * major road, khan code, sangkat pcode]. The figures are at the run radius. They are null for runs made before they
 * were stored; competitors and customer places are also null when the business type does not count them.
 */
export type RunCellRow = [
  number, number, number,
  number | null, number | null, number | null, number | null, number | null,
  number | null,
  number | null, number | null, number | null, number | null, number | null, number | null, number | null,
  string | null, string | null,
];

export interface RunCellsView {
  radiusM: number;
  weights: Record<string, number>;
  cells: RunCellRow[];
  /** False for runs made before the figures were stored. */
  hasCounts: boolean;
  /** Names of the sangkats that appear in the cells. The khan is the sangkat's own, from the same boundary source. */
  sangkats: Record<string, { name: string; nameKm: string | null; khanCode: string }>;
  sangkatSource: { source: string; licence: string | null; retrievedAt: string } | null;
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

/** Nearest mapped major road: distance in metres and its class (motorway, trunk, primary, secondary, tertiary). Null when none is within the search radius. */
export interface RoadFact {
  distanceM: number | null;
  roadClass: string | null;
  name: string | null;
}

export interface SiteInsightCompetitor {
  name: string | null;
  subcategory: string;
  distanceM: number;
  road: RoadFact;
}

export type AreaSignalLevel =
  | 'under_represented'
  | 'in_line'
  | 'over_represented'
  | 'insufficient_coverage'
  | 'insufficient_population'
  | 'no_reference';

export interface AreaSignalView {
  level: AreaSignalLevel;
  places: number;
  per10k: number | null;
  cityPer10k: number;
  expectedPlaces: number | null;
  gap: number | null;
  ratio: number | null;
  note: string;
}

export interface AreaProvenanceView {
  dataset: string;
  source: string;
  version: string | null;
  licence: string | null;
  retrievedAt: string;
  limitations: string | null;
}

/** A plain-language reading of one area for one business type: only stored fields, always with what to verify. */
export interface AreaRecommendation {
  kind: 'cafe' | 'restaurant' | 'mart' | 'general';
  level: 'worth_a_look' | 'in_line' | 'crowded' | 'no_verdict';
  /** True when the business type is not calibrated yet (D-57). */
  preview: boolean;
  headline: string;
  evidence: Array<{ field: string; label: string; value: number | string }>;
  verify: string[];
  confidence: 'high' | 'medium' | 'low';
}

/** The sangkat a site lies in, as context only. It never changes the score. */
export interface SiteAreaView {
  pcode: string;
  name: string;
  nameKm: string | null;
  population: number;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number;
  dataCoverage: 'High' | 'Medium' | 'Low';
  khan: { code: string; name: string | null; source: string; note: string };
  signal: AreaSignalView | null;
  signalFor: string | null;
  recommendation?: AreaRecommendation | null;
  notes: string[];
  attribution: string;
  provenance: AreaProvenanceView[];
}

/** Facts about one analysed site that are worked out when asked, not stored with the analysis. */
export interface SiteInsightView {
  road: RoadFact & { searchRadiusM: number };
  competitors: SiteInsightCompetitor[];
  area: SiteAreaView | null;
}

export type AreaCoverage = 'High' | 'Medium' | 'Low';

export interface AreaListMeta {
  count: number;
  classes: { boundaries: 'open'; population: 'calculated'; placeCounts: 'calculated'; roadKm: 'calculated' };
  reference: {
    population: number;
    places: number;
    placesPer10k: number;
    category?: { subcategories: string[]; places: number; per10k: number };
  };
  notes: string[];
  attribution: string;
  provenance: AreaProvenanceView[];
  sort?: string;
  order?: string;
}

export interface SangkatListItem {
  pcode: string;
  name: string;
  nameKm: string | null;
  khanCode: string;
  khanName: string | null;
  population: number;
  areaKm2: number | null;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number;
  dataCoverage: AreaCoverage;
  signal?: AreaSignalView;
}

export interface SangkatListView {
  items: SangkatListItem[];
  meta: AreaListMeta;
}

export interface KhanSummaryItem {
  khanCode: string;
  name: string;
  sangkatCount: number;
  population: number;
  areaKm2: number | null;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number | null;
  coverage: Record<AreaCoverage, number>;
  dataCoverage: AreaCoverage;
  signal?: AreaSignalView;
}

export interface KhanSummaryView {
  items: KhanSummaryItem[];
  meta: AreaListMeta;
}

export interface SangkatDetailView {
  sangkat: SangkatListItem & { khan: { code: string; name: string | null; source: string; note: string } };
  categories: Array<{ category: string | null; subcategory: string; count: number; per10k: number | null }>;
  roads: { km: number | null; byType: Array<{ type: string; km: number | null }> };
  signal?: AreaSignalView;
  recommendation?: AreaRecommendation;
  limitations: string[];
  meta: AreaListMeta;
}

const uniqueIdList = (ids: string[]) => new Set(ids).size === ids.length;

/** Sites in one comparison: the default for every plan, and the ceiling an admin can set. */
export const DEFAULT_MAX_COMPARE = 5;
export const HARD_MAX_COMPARE = 20;
export const MAX_COMPARE = DEFAULT_MAX_COMPARE;

const myComparisonBase = z.object({
  analysisIds: z.array(analysisIdSchema).min(2).max(HARD_MAX_COMPARE).refine(uniqueIdList, 'analysisIds must be unique'),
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
  analysisIds: z.array(analysisIdSchema).min(1).max(HARD_MAX_COMPARE).refine(uniqueIdList, 'analysisIds must be unique'),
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

/** The sangkat a site lies in, frozen into the report as context only. It never changes a score. */
export interface ReportArea {
  name: string;
  nameKm: string | null;
  khan: string | null;
  khanNote: string;
  /** A model estimate (WorldPop 2020 weighted by area), not a census count. */
  population: number;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number;
  coverage: 'High' | 'Medium' | 'Low';
  signal: string | null;
  notes: string[];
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
  /** Added after the first reports were made, so older reports do not have it. */
  area?: ReportArea | null;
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
  business: { name: string; type: string; description?: string | null };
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
  /** Sources and attribution for the area block of each site; absent in reports made before the area section. */
  areaSources?: ReportSource[];
  areaAttribution?: string | null;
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
  deleted: boolean;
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

export const BUSINESS_TYPE_NOTE_MIN = 20;

/** Enabling a business type for every user needs a written note on what was checked. Switching one off needs none. */
export const setBusinessTypeActiveSchema = z
  .object({ active: z.boolean(), note: z.string().trim().max(500).optional() })
  .refine((v) => !v.active || (v.note?.length ?? 0) >= BUSINESS_TYPE_NOTE_MIN, {
    message: `Write at least ${BUSINESS_TYPE_NOTE_MIN} characters about what you checked.`,
    path: ['note'],
  });

export interface AdminBusinessTypeRow {
  slug: string;
  name: string;
  group: string | null;
  isActive: boolean;
  /** True only for a type calibrated by hand. A type switched on from the admin screen is always a preview. */
  isTuned: boolean;
  competitorPlaceTypes: number;
  driverPlaceTypes: number;
  lastChange: { action: 'enabled' | 'disabled'; note: string | null; at: string; by: string | null } | null;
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

export const FEEDBACK_TOPICS = ['overall', 'assessment', 'data', 'feature', 'problem', 'other'] as const;
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export const FEEDBACK_MESSAGE_MIN = 3;
export const FEEDBACK_MESSAGE_MAX = 2000;

const blankToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

/** Public feedback from the landing page. `website` is a honeypot: a person never fills it in. */
export const createFeedbackSchema = z.object({
  topic: z.enum(FEEDBACK_TOPICS),
  rating: z.number().int().min(1).max(5).optional(),
  message: z.string().trim().min(FEEDBACK_MESSAGE_MIN).max(FEEDBACK_MESSAGE_MAX),
  email: z.preprocess(blankToUndefined, z.string().trim().max(254).email().optional()),
  website: z.string().max(200).optional(),
});

export type CreateFeedback = z.infer<typeof createFeedbackSchema>;
