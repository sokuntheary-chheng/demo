import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { SECTION_IDS, VALUES } from './content';
import { containerClass, sectionClass, SectionHeader } from './parts';

export default function AboutSection() {
  const t = useTranslations('Landing.about');
  return (
    <section id={SECTION_IDS.mission} aria-labelledby="about-title" className={`${sectionClass} bg-[#0A2A52] text-white`}>
      <div className={containerClass}>
        <SectionHeader id="about-title" eyebrow={t('eyebrow')} title={t('title')} tone="inverse" />
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {(['mission', 'vision'] as const).map((k) => (
            <article key={k} className="rounded-2xl border border-white/15 bg-white/[0.06] p-6 sm:p-8">
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#8dc2ff]">{t(`${k}Title`)}</h3>
              <p className="mt-3 text-xl font-semibold leading-snug sm:text-2xl">{t(k)}</p>
            </article>
          ))}
        </div>
        <h3 className="mt-14 text-center text-sm font-bold uppercase tracking-widest text-[#8dc2ff]">{t('valuesTitle')}</h3>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {VALUES.map((v) => (
            <li key={v.key} className="rounded-xl bg-white p-4 text-[#172554]">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#e7eefc] text-[#1d4ed8]">
                <Icon name={v.icon} size={20} />
              </span>
              <h4 className="mt-3 font-bold">{t(`values.${v.key}.title`)}</h4>
              <p className="mt-1 text-sm text-[#5b6b82]">{t(`values.${v.key}.body`)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-sm text-white/70">{t('draftNote')}</p>
      </div>
    </section>
  );
}
