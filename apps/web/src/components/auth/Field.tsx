'use client';

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: string;
  startIcon?: ReactNode;
  endAdornment?: ReactNode;
  labelAction?: ReactNode;
}

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, hint, className, startIcon, endAdornment, labelAction, ...input },
  ref,
) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-medium text-ink-soft">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        {startIcon && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted">
            {startIcon}
          </span>
        )}
        <input
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full rounded-lg border bg-surface px-3 py-2 outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/25 ${startIcon ? 'pl-10' : ''} ${endAdornment ? 'pr-11' : ''} ${error ? 'border-danger' : 'border-line'} ${className ?? ''}`}
          {...input}
        />
        {endAdornment && <span className="absolute inset-y-0 right-1 grid place-items-center">{endAdornment}</span>}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
});

export default Field;

export function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={busy}
      className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.99] disabled:opacity-60"
    >
      {busy && (
        <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      )}
      {children}
    </button>
  );
}
