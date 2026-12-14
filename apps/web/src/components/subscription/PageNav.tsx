'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { Translate } from '../../lib/format';

export const NAV_SECTIONS = ['current', 'plans', 'compare', 'requests', 'faq'] as const;
type Section = (typeof NAV_SECTIONS)[number];

/** The page scrolls inside the app's main area, not the window. */
const scroller = () => document.querySelector('main');

/** Tabs that stay at the top while the page scrolls and follow the section in view, plus a back-to-top button. */
export default function PageNav({ ready }: { ready: boolean }) {
  const t = useTranslations() as Translate;
  const [active, setActive] = useState<Section>('current');
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const root = scroller();
    if (!root || !ready) return;
    const update = () => {
      setShowTop(root.scrollTop > 400);
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.35;
      let current: Section = NAV_SECTIONS[0];
      for (const id of NAV_SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    update();
    root.addEventListener('scroll', update, { passive: true });
    return () => root.removeEventListener('scroll', update);
  }, [ready]);

  return (
    <>
      <nav
        aria-label={t('Subscription.sectionsLabel')}
        className="sticky top-0 z-30 -mx-6 border-b border-line bg-canvas/95 px-6 backdrop-blur"
      >
        <ul className="flex gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV_SECTIONS.map((id) => (
            <li key={id} className="shrink-0">
              <a
                href={`#${id}`}
                aria-current={active === id ? 'true' : undefined}
                onClick={() => setActive(id)}
                className={`block border-b-2 py-3 text-sm font-medium ${
                  active === id ? 'border-brand text-brand' : 'border-transparent text-ink-soft hover:text-ink'
                }`}
              >
                {t(`Subscription.sections.${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {showTop && (
        <button
          type="button"
          aria-label={t('Subscription.backToTop')}
          onClick={() => scroller()?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-4 z-40 grid h-11 w-11 place-items-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-dark lg:right-8"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </>
  );
}
