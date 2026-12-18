export const BILLING_TIME_ZONE = 'Asia/Phnom_Penh';

export function formatMoney(amount: number, currency: string | null, locale: string): string {
  if (!currency) return String(amount);
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
}

export function formatDate(value: string | null, locale: string): string {
  if (!value) return '–';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: BILLING_TIME_ZONE }).format(new Date(value));
}

export function daysLeft(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  return Math.max(0, Math.ceil((new Date(value).getTime() - now) / 86_400_000));
}

export const REQUEST_TONE = {
  pending: 'amber',
  under_review: 'brand',
  awaiting_payment: 'amber',
  approved: 'teal',
  rejected: 'danger',
  cancelled: 'neutral',
  activated: 'teal',
} as const;

export const PAYMENT_TONE = {
  not_applicable: 'neutral',
  awaiting_verification: 'amber',
  paid: 'teal',
  failed: 'danger',
} as const;

export interface RequestDraft {
  type: 'upgrade' | 'downgrade' | 'renewal' | 'enterprise_quote';
  planCode: 'free' | 'business' | 'enterprise';
  billingPeriod?: 'monthly' | 'yearly';
  nonce: number;
}
