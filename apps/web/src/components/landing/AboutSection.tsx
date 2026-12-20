import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { anchorClass, SECTION_IDS, VALUES } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';
import RoadmapSection from './RoadmapSection';
import TeamSection from './TeamSection';

export default function AboutSection() {
  const t = useTranslations('Landing.about');
  return (
    <section id={SECTION_IDS.about} aria-labelledby="about-title" className={`${sectionClass} ${anchorClass}`}>
      <div className={containerClass}>
        <SectionHeader id="about-title" eyebrow={t('eyebrow')} title={t('title')} />

        <div id={SECTION_IDS.mission} className={`${anchorClass} mt-12`}>
          <div className="grid gap-5 md:grid-cols-2">
            {(['mission', 'vision'] as const).map((k) => (
              <article key={k} data-float className="rounded-xl border border-line bg-surface p-6">
                <h3 className="text-sm font-bold uppercase tracking-wide text-brand-dark dark:text-brand">{t(`${k}Title`)}</h3>
                <p className="mt-3 text-lg font-semibold leading-snug text-ink">{t(k)}</p>
              </article>
            ))}
          </div>
          <h3 className="mt-10 text-xl font-bold text-ink">{t('valuesTitle')}</h3>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {VALUES.map((v, i) => (
              <li key={v.key} data-float style={floatDelay(i, 5)} className="rounded-xl border border-line bg-canvas p-4">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand-dark dark:text-brand">
                  <Icon name={v.icon} size={20} />
                </span>
                <h4 className="mt-3 font-bold text-ink">{t(`values.${v.key}.title`)}</h4>
                <p className="mt-1 text-sm text-muted">{t(`values.${v.key}.body`)}</p>
              </li>
            ))}
          </ul>
        </div>

        <TeamSection />
        <RoadmapSection />
      </div>
    </section>
  );
}
