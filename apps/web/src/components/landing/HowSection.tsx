import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { HOW_STEPS, SECTION_IDS } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

const FACTOR_BARS = [80, 55, 68, 40, 62];

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold text-ink">{value}</p>
    </div>
  );
}

function StepVisual({ step }: { step: 's1' | 's2' | 's3' }) {
  const t = useTranslations('Landing.how');
  if (step === 's1') {
    return (
      <div className="grid grid-cols-2 gap-2">
        <Chip label={t('s1.typeLabel')} value={t('s1.typeValue')} />
        <Chip label={t('s1.areaLabel')} value={t('s1.areaValue')} />
      </div>
    );
  }
  if (step === 's2') {
    return (
      <div className="relative h-24 overflow-hidden rounded-lg border border-line bg-gradient-to-br from-brand-soft to-teal-soft">
        {[
          { letter: 'A', style: 'left-[14%] top-[40%]' },
          { letter: 'B', style: 'left-[46%] top-[18%]' },
          { letter: 'C', style: 'left-[72%] top-[46%]' },
        ].map((p) => (
          <span
            key={p.letter}
            title={t('s2.pinLabel', { letter: p.letter })}
            className={`w2o-pin absolute ${p.style}`}
          >
            {p.letter}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-1.5" aria-hidden>
      {FACTOR_BARS.map((w, i) => (
        <div key={i} className="h-2 rounded-full bg-canvas">
          <div className="h-2 rounded-full bg-brand" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

export default function HowSection() {
  const t = useTranslations('Landing.how');
  return (
    <section id={SECTION_IDS.how} aria-labelledby="how-title" className={sectionClass}>
      <div className={containerClass}>
        <SectionHeader id="how-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ol className="relative mt-12 grid gap-6 md:grid-cols-3">
          <span aria-hidden className="absolute left-[16.7%] right-[16.7%] top-6 hidden h-px border-t-2 border-dashed border-brand/30 md:block" />
          {HOW_STEPS.map((step, i) => (
            <li key={step.key} data-float style={floatDelay(i)} className="w2o-lift relative rounded-2xl border border-line bg-surface p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-lg font-extrabold text-white ring-4 ring-surface">
                  {i + 1}
                </span>
                <span className="w2o-bob grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand-dark dark:text-brand">
                  <Icon name={step.icon} size={20} />
                </span>
                <span className="sr-only">{t('stepLabel', { n: i + 1 })}</span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-ink">{t(`${step.key}.title`)}</h3>
              <p className="mt-1 text-muted">{t(`${step.key}.body`)}</p>
              <div className="mt-4">
                <StepVisual step={step.key} />
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center text-sm text-muted">{t('illustrationNote')}</p>
        <p className="mx-auto mt-2 max-w-2xl text-center text-sm font-medium text-ink-soft">{t('notGuarantee')}</p>
      </div>
    </section>
  );
}
