import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { containerClass, primaryButton, secondaryButton } from './parts';

export default function FinalCta() {
  const t = useTranslations('Landing.cta');
  return (
    <section aria-labelledby="cta-title" className="px-4 py-16 sm:px-6 sm:py-20">
      <div className={`${containerClass} w2o-reveal rounded-2xl border border-brand/30 bg-brand-soft px-6 py-12 text-center sm:px-10`}>
        <h2 id="cta-title" className="mx-auto max-w-2xl text-balance text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {t('title')}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-base text-ink-soft sm:text-lg">{t('body')}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <AuthLink mode="register" className={`${primaryButton} w-full sm:w-auto`}>
            {t('primary')}
          </AuthLink>
          <Link href="/pricing" className={`${secondaryButton} w-full sm:w-auto`}>
            {t('secondary')}
          </Link>
        </div>
      </div>
    </section>
  );
}
