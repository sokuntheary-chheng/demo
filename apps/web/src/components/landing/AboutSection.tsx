import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { anchorClass, SECTION_IDS, VALUES } from './content';
import { containerClass, floatDelay, iconChip, sectionClass, SectionHeader } from './parts';

export default function AboutSection() {
  const t = useTranslations('Landing.about');
  return (
    <section id={SECTION_IDS.about} aria-labelledby="about-title" className={`${sectionClass} ${anchorClass} w2o-backdrop`}>
      <div className={containerClass}>
        <SectionHeader id="about-title" eyebrow={t('eyebrow')} title={t('title')} />

        <div id={SECTION_IDS.mission} className={`${anchorClass} mt-14`}>
          <div className="grid gap-6 md:grid-cols-2">
            <article
              data-float
              className="rounded-[1.25rem] bg-gradient-to-br from-[#1d4ed8] via-[#1b85d1] to-[#0f766e] p-7 text-white shadow-xl shadow-brand/25"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-white/80">{t('missionTitle')}</h3>
              <p className="mt-3 text-lg font-semibold leading-snug">{t('mission')}</p>
            </article>
            <article data-float className="w2o-card p-7">
              <h3 className="text-sm font-bold uppercase tracking-wider text-brand-dark dark:text-brand">{t('visionTitle')}</h3>
              <p className="mt-3 text-lg font-semibold leading-snug text-ink">{t('vision')}</p>
            </article>
          </div>
          <h3 className="mt-14 text-center text-2xl font-extrabold tracking-tight text-ink">{t('valuesTitle')}</h3>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {VALUES.map((v, i) => (
              <li key={v.key} data-float style={floatDelay(i, 5)} className="w2o-card p-5">
                <span className={`${iconChip} h-11 w-11`}>
                  <Icon name={v.icon} size={20} />
                </span>
                <h4 className="mt-4 font-bold text-ink">{t(`values.${v.key}.title`)}</h4>
                <p className="mt-1 text-sm text-muted">{t(`values.${v.key}.body`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
