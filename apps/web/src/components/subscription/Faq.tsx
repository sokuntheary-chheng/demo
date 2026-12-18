'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import type { Translate } from '../../lib/format';

const ITEMS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export default function SubscriptionFaq() {
  const t = useTranslations() as Translate;
  const [open, setOpen] = useState<string | null>(null);
  const base = useId();
  return (
    <section id="faq" aria-labelledby="sub-faq" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <h2 id="sub-faq" className="text-lg font-bold">
        {t('Subscription.faq.title')}
      </h2>
      <ul className="mt-3 grid gap-2">
        {ITEMS.map((n) => {
          const expanded = open === n;
          return (
            <li key={n} className="rounded-lg border border-line">
              <h3>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`${base}-${n}`}
                  onClick={() => setOpen(expanded ? null : n)}
                  className="flex w-full items-center justify-between gap-3 p-3 text-left font-semibold"
                >
                  {t(`Subscription.faq.q${n}`)}
                  <span aria-hidden className={`text-muted transition-transform ${expanded ? 'rotate-180' : ''}`}>▾</span>
                </button>
              </h3>
              {expanded && (
                <p id={`${base}-${n}`} className="border-t border-line px-3 pb-3 pt-2 text-muted">
                  {t(`Subscription.faq.a${n}`)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
