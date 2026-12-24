import type { CSSProperties, ReactNode } from 'react';
import Icon from '../shell/Icon';

/** Delay for the float-in of the n-th card in a row of three, so a row appears one card after another. */
export const floatDelay = (i: number, columns = 3): CSSProperties => ({ '--d': `${(i % columns) * 100}ms` }) as CSSProperties;

export const sectionClass = 'scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24';
export const containerClass = 'mx-auto w-full max-w-6xl';

export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-6 py-3 font-semibold text-white shadow-sm hover:bg-brand-dark';
export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-6 py-3 font-semibold text-ink hover:bg-brand-soft';

export const ctaButton =
  'w2o-grad-btn inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 py-3 font-semibold text-white';
export const ghostButton =
  'inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-surface px-7 py-3 font-semibold text-ink shadow-sm hover:bg-brand-soft';

export const iconChip =
  'grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-teal text-white shadow-md shadow-brand/30';

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-dark dark:text-brand">
      {children}
    </span>
  );
}

export function SectionPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft shadow-sm">
      <span aria-hidden className="h-2 w-2 rounded-full bg-gradient-to-br from-brand to-teal" />
      {children}
    </span>
  );
}

/** Puts the closing word or two of a heading in the brand gradient. A one-word heading stays plain. */
function GradientTail({ text }: { text: string }) {
  const words = text.split(' ');
  if (words.length < 2) return <>{text}</>;
  const tail = words.length >= 5 ? 2 : 1;
  return (
    <>
      {words.slice(0, -tail).join(' ')} <span className="w2o-grad-static">{words.slice(-tail).join(' ')}</span>
    </>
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
  const inverse = tone === 'inverse';
  return (
    <header data-float className={`max-w-3xl ${centered ? 'mx-auto text-center' : ''}`}>
      <SectionPill>{eyebrow}</SectionPill>
      <h2
        id={id}
        className={`mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15] ${inverse ? 'text-white' : 'text-ink'}`}
      >
        {inverse ? title : <GradientTail text={title} />}
      </h2>
      {body && <p className={`mt-4 text-base sm:text-lg ${inverse ? 'text-white/80' : 'text-muted'}`}>{body}</p>}
    </header>
  );
}

/** The arrow used for every forward link and button on the landing page: it floats gently and leaves a faint trail. */
export function MovingArrow({ size = 16, strokeWidth }: { size?: number; strokeWidth?: number }) {
  return (
    <span className="w2o-arrow">
      <Icon name="arrowRight" size={size} strokeWidth={strokeWidth} />
    </span>
  );
}
