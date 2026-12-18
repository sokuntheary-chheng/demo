import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import Icon from '../shell/Icon';
import { SECTION_IDS } from './content';
import { containerClass, primaryButton, sectionClass, SectionHeader } from './parts';

export default function ContactSection() {
  const t = useTranslations('Landing.contact');
  return (
    <section id={SECTION_IDS.contact} aria-labelledby="contact-title" className={sectionClass}>
      <div className={containerClass}>
        <SectionHeader id="contact-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <div className="w2o-reveal mx-auto mt-10 max-w-xl rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand-dark dark:text-brand">
            <Icon name="help" size={22} />
          </span>
          <h3 className="mt-3 text-lg font-bold text-ink">{t('helpTitle')}</h3>
          <p className="mt-1 text-muted">{t('helpBody')}</p>
          <Link href="/help" className={`${primaryButton} mt-5`}>
            {t('helpCta')}
          </Link>
          <p className="mt-4 text-sm text-muted">{t('noEmail')}</p>
        </div>
      </div>
    </section>
  );
}
