import type { CSSProperties, ReactNode } from 'react';

/** Delay for the float-in of the n-th card in a row of three, so a row appears one card after another. */
export const floatDelay = (i: number, columns = 3): CSSProperties => ({ '--d': `${(i % columns) * 100}ms` }) as CSSProperties;

export const sectionClass = 'scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20';
export const containerClass = 'mx-auto w-full max-w-6xl';

export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-6 py-3 font-semibold text-white shadow-sm hover:bg-brand-dark';
export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-6 py-3 font-semibold text-ink hover:bg-brand-soft';

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-dark dark:text-brand">
      {children}
    </span>
  );
}

export function SectionHeader({
  id,
  eyebrow,
  title,
  body,
  align = 'center',
  tone = 'default',
}: {
  id: string;
  eyebrow: string;
  title: string;
  body?: string;
  align?: 'center' | 'left';
  tone?: 'default' | 'inverse';
}) {
  const centered = align === 'center';
  return (
    <header data-float className={`max-w-3xl ${centered ? 'mx-auto text-center' : ''}`}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className={`mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl ${tone === 'inverse' ? 'text-white' : 'text-ink'}`}
      >
        {title}
      </h2>
      {body && (
        <p className={`mt-3 text-base sm:text-lg ${tone === 'inverse' ? 'text-white/80' : 'text-muted'}`}>{body}</p>
      )}
    </header>
  );
}
