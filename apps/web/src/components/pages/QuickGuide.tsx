'use client';

import { WIZARD_STEPS } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Icon from '../shell/Icon';

const STORAGE_KEY = 'w2o.quickGuideDismissed';

export default function QuickGuide() {
  const t = useTranslations('Dashboard');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(STORAGE_KEY) !== '1');
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      return;
    }
  }

  return (
    <section aria-labelledby="dash-steps" className="rounded-xl border border-line bg-surface px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <h2 id="dash-steps" className="text-base font-semibold">
          {t('stepsTitle')}
        </h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('dismissGuide')}
          className="rounded-md p-1 text-muted hover:bg-canvas"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      <ol className="mt-3 grid gap-4 md:grid-cols-3">
        {(['s1', 's2', 's3'] as const).map((k, i) => (
          <li key={k} className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">
                {i + 1}. {t(`steps.${k}.title`)}
              </p>
              <p className="text-sm text-muted">{t(`steps.${k}.body`, { total: WIZARD_STEPS })}</p>
            </div>
            {i < 2 && (
              <span aria-hidden className="hidden text-muted md:block">
                <Icon name="arrowRight" size={16} />
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
