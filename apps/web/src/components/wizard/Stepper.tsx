'use client';

import { useTranslations } from 'next-intl';
import { STEP_IDS } from '../../lib/wizard';

export default function Stepper({ step, onGo }: { step: number; onGo: (step: number) => void }) {
  const t = useTranslations('Wizard');
  return (
    <ol aria-label={t('stepsLabel')} className="flex flex-wrap gap-2">
      {STEP_IDS.map((id, i) => {
        const n = i + 1;
        const current = n === step;
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={current ? 'step' : undefined}
              onClick={() => onGo(n)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 font-medium ${current ? 'border-brand bg-brand text-white' : n < step ? 'border-teal bg-teal-soft text-teal' : 'border-line bg-surface text-ink-soft'}`}
            >
              <span aria-hidden className="font-bold">
                {n < step ? '✓' : n}
              </span>
              {t(`steps.${id}`)}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
