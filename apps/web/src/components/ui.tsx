'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted">
      <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-brand" />
      {label}
    </span>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTranslations('Common');
  return (
    <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-danger">
      <p>{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-md border border-danger/40 bg-surface px-3 py-1 font-medium text-danger hover:bg-danger-soft"
        >
          {t('tryAgain')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface p-5 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-muted">{children}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'brand' | 'teal' | 'amber' | 'danger';
}) {
  const tones = {
    neutral: 'bg-canvas text-ink-soft',
    brand: 'bg-brand-soft text-brand-dark',
    teal: 'bg-teal-soft text-teal',
    amber: 'bg-amber-soft text-amber',
    danger: 'bg-danger-soft text-danger',
  };
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
