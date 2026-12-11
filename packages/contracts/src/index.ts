import { DEFAULT_RADIUS_M, isSupportedRadius, SUPPORTED_RADII_M } from '@where2open/scoring';
import { z } from 'zod';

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
