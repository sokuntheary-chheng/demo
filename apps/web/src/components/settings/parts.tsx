'use client';

import type { ReactNode } from 'react';

export const SETTINGS_SECTIONS = [
  'profile',
  'email',
  'password',
  'security',
  'sessions',
  'notifications',
  'preferences',
  'privacy',
  'delete',
] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number];

interface SectionProps {
  id: SettingsSectionId;
  title: string;
  description?: string;
  danger?: boolean;
  children: ReactNode;
}

export function SettingsSection({ id, title, description, danger, children }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-4 rounded-xl border bg-surface p-5 ${danger ? 'border-danger/40' : 'border-line'}`}
    >
      <h2 id={`${id}-title`} className={`text-lg font-semibold ${danger ? 'text-danger' : ''}`}>
        {title}
      </h2>
      {description && <p className="mt-1 text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** A confirmed result. The check mark and the words carry the meaning, so colour is never the only signal. */
export function SuccessNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-teal">
      <span aria-hidden="true">✓ </span>
      {children}
    </p>
  );
}

export function SecondaryButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function SubmitDisabled({
  busy,
  disabled,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function SelectField({
  id,
  label,
  hint,
  children,
  ...select
}: React.SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-medium text-ink-soft">
        {label}
      </label>
      <select
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="rounded-lg border border-line bg-surface px-3 py-2"
        {...select}
      >
        {children}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
