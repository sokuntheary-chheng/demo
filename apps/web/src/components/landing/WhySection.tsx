import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { SECTION_IDS } from './content';
import { containerClass, sectionClass, SectionHeader } from './parts';

const PROBLEMS = ['p1', 'p2', 'p3'] as const;
const SOLUTIONS = ['s1', 's2', 's3', 's4'] as const;

export default function WhySection() {
  const t = useTranslations('Landing.why');
  return (
    <section id={SECTION_IDS.why} aria-labelledby="why-title" className={`${sectionClass} bg-canvas`}>
      <div className={containerClass}>
        <SectionHeader id="why-title" eyebrow={t('eyebrow')} title={t('title')} />
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <article data-float className="rounded-xl border border-line bg-surface p-6">
            <h3 className="text-lg font-bold text-ink">{t('problemTitle')}</h3>
            <ul className="mt-4 grid gap-3">
              {PROBLEMS.map((k) => (
                <li key={k} className="flex gap-3 text-ink-soft">
                  <span className="mt-0.5 shrink-0 text-muted">
                    <Icon name="close" size={18} strokeWidth={2.2} />
                  </span>
                  {t(`problem.${k}`)}
                </li>
              ))}
            </ul>
          </article>
          <article data-float className="rounded-xl border border-brand/40 bg-surface p-6 shadow-sm">
            <h3 className="text-lg font-bold text-ink">{t('solutionTitle')}</h3>
            <ul className="mt-4 grid gap-3">
              {SOLUTIONS.map((k) => (
                <li key={k} className="flex gap-3 text-ink-soft">
                  <span className="mt-0.5 shrink-0 text-teal">
                    <Icon name="check" size={18} strokeWidth={2.4} />
                  </span>
                  {t(`solution.${k}`)}
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
