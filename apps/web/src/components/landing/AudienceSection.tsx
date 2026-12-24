import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Badge } from '../ui';
import Icon from '../shell/Icon';
import { anchorClass, AUDIENCE_TYPES, SECTION_IDS, USE_CASES } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

type AudienceKey = (typeof AUDIENCE_TYPES)[number]['key'];

const TORN_DEPTH = 14;

function tornPoints(seed: number, edge: 'top' | 'bottom'): string[] {
  const steps = 34;
  const points: string[] = [];
  let state = seed;
  for (let i = 0; i <= steps; i += 1) {
    state = (state * 9301 + 49297) % 233280;
    const depth = Math.round((state / 233280) * TORN_DEPTH);
    const x = ((i / steps) * 100).toFixed(2);
    points.push(edge === 'top' ? `${x}% ${depth}px` : `${x}% calc(100% - ${depth}px)`);
  }
  return edge === 'top' ? points : points.reverse();
}

const tornClip = (seed: number) => `polygon(${[...tornPoints(seed, 'top'), ...tornPoints(seed + 7, 'bottom')].join(', ')})`;

const bannerClass: Record<AudienceKey, string> = {
  cafe: 'bg-gradient-to-r from-brand-dark to-teal border-t-[14px] border-[#1e3a8a]',
  mart: 'bg-[#0284c7] border-t-[14px] border-[#0369a1]',
  restaurant: 'bg-brand border-t-[14px] border-brand-dark',
};

const glyphProps = {
  width: 64,
  height: 64,
  viewBox: '0 0 64 64',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const glyphs: Record<AudienceKey, ReactNode> = {
  cafe: (
    <svg {...glyphProps}>
      <path d="M10 30h38v8a14 14 0 0 1-14 14h-10a14 14 0 0 1-14-14z" />
      <path d="M48 33h4a5 5 0 0 1 0 10h-5" />
      <path d="M6 56h46" />
      <path d="M20 8c-3 3 3 5 0 9M29 8c-3 3 3 5 0 9M38 8c-3 3 3 5 0 9" />
    </svg>
  ),
  mart: (
    <svg {...glyphProps}>
      <path d="M8 22 13 8h38l5 14" />
      <path d="M8 22a6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0" />
      <path d="M12 28v28h40V28" />
      <path d="M22 56V40h12v16M40 36h8v10h-8z" />
    </svg>
  ),
  restaurant: (
    <svg {...glyphProps}>
      <path d="M10 8v14a5 5 0 0 0 10 0V8M15 8v48" />
      <circle cx="37" cy="32" r="14" />
      <circle cx="37" cy="32" r="8" />
      <path d="M58 8c-5 4-6 14-6 22h6zM58 30v26" />
    </svg>
  ),
};

function Paperclip() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 90"
      className="pointer-events-none absolute -top-3 left-5 z-10 h-[5.5rem] w-10 text-[#0f172a] dark:text-slate-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="4.5"
      strokeLinecap="round"
    >
      <path d="M12 56V20a9 9 0 0 1 18 0v52a14 14 0 0 1-28 0V26" transform="translate(4 0)" />
    </svg>
  );
}

export default function AudienceSection() {
  const t = useTranslations('Landing.audience');
  return (
    <section id={SECTION_IDS.audience} aria-labelledby="audience-title" className={`${sectionClass} ${anchorClass}`}>
      <div className={containerClass}>
        <SectionHeader id="audience-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {AUDIENCE_TYPES.map((a, i) => (
            <li key={a.key} data-float style={floatDelay(i)} className="relative pt-4">
              <Paperclip />
              <div className="drop-shadow-[0_14px_22px_rgba(23,37,84,0.16)] transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <article className="flex h-full flex-col bg-surface pb-12" style={{ clipPath: tornClip(11 + i * 17) }}>
                  <div className="h-14" aria-hidden="true" />
                  <div className={`grid h-32 place-items-center text-white ${bannerClass[a.key]}`}>{glyphs[a.key]}</div>
                  <div className="flex flex-1 flex-col items-center px-6 pt-6 text-center">
                    <Badge tone={a.status === 'available' ? 'teal' : 'amber'}>{t(`status.${a.status}`)}</Badge>
                    <h3 className="mt-3 text-2xl font-bold text-ink">{t(`types.${a.key}.title`)}</h3>
                    <p className="mt-2 text-muted">{t(`types.${a.key}.body`)}</p>
                    <div className="mt-auto w-full pt-5">
                      <p className="border-t border-line pt-4 text-sm text-ink-soft">{t(`types.${a.key}.note`)}</p>
                    </div>
                  </div>
                </article>
              </div>
            </li>
          ))}
        </ul>
        <div data-float className="mt-12 rounded-[1.25rem] border border-line bg-brand-soft/50 p-6 sm:p-8">
          <h3 className="text-lg font-bold text-ink">{t('useCasesTitle')}</h3>
          <ul className="mt-4 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {USE_CASES.map((u) => (
              <li key={u} className="flex gap-3 text-ink-soft">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal text-white">
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </span>
                {t(`useCases.${u}`)}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-5 text-center text-sm text-muted">{t('previewNote')}</p>
      </div>
    </section>
  );
}
