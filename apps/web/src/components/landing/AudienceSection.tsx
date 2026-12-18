import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { AUDIENCES, SECTION_IDS } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

export default function AudienceSection() {
  const t = useTranslations('Landing.audience');
  return (
    <section id={SECTION_IDS.audience} aria-labelledby="audience-title" className={sectionClass}>
      <div className={containerClass}>
        <SectionHeader id="audience-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a, i) => (
            <li key={a.key} data-float style={floatDelay(i, 4)} className="w2o-lift rounded-xl border border-line bg-surface p-5">
              <span className="w2o-bob grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand-dark dark:text-brand">
                <Icon name={a.icon} size={22} />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">{t(`items.${a.key}.title`)}</h3>
              <p className="mt-1 text-muted">{t(`items.${a.key}.body`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
