'use client';

import { useTranslations } from 'next-intl';
import { STEP_IDS, stepStatus, type WizardForm } from '../../lib/wizard';

const STYLE = {
  current: 'border-brand text-ink',
  done: 'border-teal text-ink',
  attention: 'border-amber text-ink',
  todo: 'border-line text-muted',
} as const;

const MARK = {
  current: 'bg-brand text-white',
  done: 'bg-teal text-white',
  attention: 'bg-amber-soft text-ink ring-1 ring-amber',
  todo: 'bg-canvas text-muted ring-1 ring-line',
} as const;

export default function Stepper({
  step,
  reached,
  form,
  onGo,
}: {
  step: number;
  reached: number;
  form: WizardForm;
  onGo: (step: number) => void;
}) {
  const t = useTranslations('Wizard');
  return (
    <ol aria-label={t('stepsLabel')} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {STEP_IDS.map((id, i) => {
        const status = stepStatus(id, form, step, reached);
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={status === 'current' ? 'step' : undefined}
              onClick={() => onGo(i + 1)}
              className={`flex h-full w-full items-start gap-2 border-t-4 pt-2 text-left ${STYLE[status]}`}
            >
              <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${MARK[status]}`}>
                {status === 'done' ? '✓' : status === 'attention' ? '!' : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-tight">{t(`steps.${id}`)}</span>
                <span className="block text-xs text-muted">{t(`status.${status}`)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
