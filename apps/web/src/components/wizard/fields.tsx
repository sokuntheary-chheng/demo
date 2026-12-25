'use client';

import { useTranslations } from 'next-intl';
import type { FormErrors, WizardForm } from '../../lib/wizard';

export interface StepProps {
  form: WizardForm;
  errors: FormErrors;
  update: (patch: Partial<WizardForm>) => void;
}

export const inputClass = (invalid: boolean) => `rounded-lg border bg-surface px-3 py-2 ${invalid ? 'border-danger' : 'border-line'}`;

export function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations('Wizard.errors');
  if (!code) return null;
  return (
    <p id={id} role="alert" className="text-xs text-danger">
      {t(code)}
    </p>
  );
}

export function humanize(code: string): string {
  const text = code.replace(/[_-]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
