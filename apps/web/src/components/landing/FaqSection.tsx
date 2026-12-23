'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { anchorClass, FAQ_KEYS, SECTION_IDS } from './content';
import FeedbackButton from './FeedbackButton';
import { sectionClass, SectionHeader } from './parts';

type FaqKey = (typeof FAQ_KEYS)[number];

const ACTIONS: Partial<Record<FaqKey, { kind: 'register' | 'pricing' | 'feedback'; label: 'toRegister' | 'toPricing' | 'toFeedback' }>> = {
  q10: { kind: 'register', label: 'toRegister' },
  q11: { kind: 'pricing', label: 'toPricing' },
  q12: { kind: 'feedback', label: 'toFeedback' },
};

const actionClass = 'mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline';

export default function FaqSection() {
  const t = useTranslations('Landing.faq');
  const baseId = useId();
  const [open, setOpen] = useState<FaqKey | null>('q1');

  return (
    <section id={SECTION_IDS.faq} aria-labelledby="faq-title" className={`${sectionClass} ${anchorClass} bg-surface`}>
      <div className="mx-auto w-full max-w-3xl">
        <SectionHeader id="faq-title" eyebrow={t('eyebrow')} title={t('title')} />
        <ul data-float className="mt-10 overflow-hidden rounded-2xl border border-line bg-surface shadow-lg shadow-brand/10">
          {FAQ_KEYS.map((key, i) => {
            const expanded = open === key;
            const n = key.slice(1);
            const buttonId = `${baseId}-b${n}`;
            const panelId = `${baseId}-p${n}`;
            const action = ACTIONS[key];
            const label = action && (
              <>
                {t(action.label)}
                <Icon name="arrowRight" size={14} />
              </>
            );
            return (
              <li key={key} className={`border-l-[3px] transition-colors ${i > 0 ? 'border-t border-t-line' : ''} ${expanded ? 'border-l-brand bg-brand-soft/30' : 'border-l-transparent hover:bg-canvas'}`}>
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpen(expanded ? null : key)}
                    className="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left sm:px-5"
                  >
                    <span
                      aria-hidden
                      className={`grid h-8 w-9 shrink-0 place-items-center rounded-lg text-sm font-semibold transition-colors ${expanded ? 'bg-brand text-white' : 'bg-canvas text-muted'}`}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="flex-1 text-base font-semibold text-ink">{t(key)}</span>
                    <span aria-hidden className={`shrink-0 text-muted transition-transform duration-200 ${expanded ? 'rotate-90 text-brand' : ''}`}>
                      <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-[grid-template-rows] duration-200 ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className="overflow-hidden" {...(expanded ? {} : { inert: true })}>
                    <div className="pb-4 pl-[4.5rem] pr-5 text-ink-soft">
                      <p>{t(`a${n}`)}</p>
                      {action?.kind === 'register' && (
                        <AuthLink mode="register" className={actionClass}>
                          {label}
                        </AuthLink>
                      )}
                      {action?.kind === 'pricing' && (
                        <Link href="/pricing" className={actionClass}>
                          {label}
                        </Link>
                      )}
                      {action?.kind === 'feedback' && <FeedbackButton className={actionClass}>{label}</FeedbackButton>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
