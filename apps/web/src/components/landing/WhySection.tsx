import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { SECTION_IDS, WHY_CARDS } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

export default function WhySection() {
  const t = useTranslations('Landing.why');
  return (
    <section id={SECTION_IDS.why} aria-labelledby="why-title" className={`${sectionClass} bg-canvas`}>
      <div className={containerClass}>
        <SectionHeader id="why-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WHY_CARDS.map((card, i) => (
            <li key={card.key} data-float style={floatDelay(i)} className="w2o-lift rounded-xl border border-line bg-surface p-5">
              <span className="w2o-bob grid h-11 w-11 place-items-center rounded-lg bg-brand-soft text-brand-dark dark:text-brand">
                <Icon name={card.icon} size={22} />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">{t(`cards.${card.key}.title`)}</h3>
              <p className="mt-1 text-muted">{t(`cards.${card.key}.body`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
