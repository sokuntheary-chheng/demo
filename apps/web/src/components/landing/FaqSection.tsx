'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { FAQ_KEYS, SECTION_IDS } from './content';
import { floatDelay, sectionClass, SectionHeader } from './parts';

type FaqKey = (typeof FAQ_KEYS)[number];

const ACTIONS: Partial<Record<FaqKey, { href: '/pricing' | '/register' | '/help'; label: 'toPricing' | 'toRegister' | 'toHelp' }>> = {
  q10: { href: '/register', label: 'toRegister' },
  q11: { href: '/pricing', label: 'toPricing' },
  q12: { href: '/help', label: 'toHelp' },
};

export default function FaqSection() {
  const t = useTranslations('Landing.faq');
  const baseId = useId();
  const [open, setOpen] = useState<FaqKey | null>('q1');

  return (
    <section id={SECTION_IDS.faq} aria-labelledby="faq-title" className={`${sectionClass} bg-canvas`}>
      <div className="mx-auto w-full max-w-3xl">
        <SectionHeader id="faq-title" eyebrow={t('eyebrow')} title={t('title')} />
        <ul className="mt-10 grid gap-3">
          {FAQ_KEYS.map((key, i) => {
            const expanded = open === key;
            const n = key.slice(1);
            const buttonId = `${baseId}-b${n}`;
            const panelId = `${baseId}-p${n}`;
            const action = ACTIONS[key];
            return (
              <li key={key} data-float style={floatDelay(0)} className="rounded-xl border border-line bg-surface">
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpen(expanded ? null : key)}
                    className="flex min-h-14 w-full items-center gap-3 p-4 text-left"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-dark dark:text-brand">
                      {i + 1}
                    </span>
                    <span className="flex-1 text-base font-semibold text-ink">{t(key)}</span>
                    <span
                      aria-hidden
                      className={`shrink-0 text-brand transition-transform duration-200 ${expanded ? 'rotate-45' : ''}`}
                    >
                      <Icon name="plus" size={20} strokeWidth={2.2} />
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
                    <div className="px-4 pb-4 pl-14 text-ink-soft">
                      <p>{t(`a${n}`)}</p>
                      {action && (action.href === '/register' ? (
                        <AuthLink
                          mode="register"
                          className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline"
                        >
                          {t(action.label)}
                          <Icon name="arrowRight" size={14} />
                        </AuthLink>
                      ) : (
                        <Link
                          href={action.href}
                          className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline"
                        >
                          {t(action.label)}
                          <Icon name="arrowRight" size={14} />
                        </Link>
                      ))}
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
