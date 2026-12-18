import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { containerClass } from './parts';

export default function FinalCta() {
  const t = useTranslations('Landing.cta');
  return (
    <section aria-labelledby="cta-title" className="bg-gradient-to-br from-[#1d4ed8] to-[#0A2A52] px-4 py-16 text-white sm:px-6 sm:py-20">
      <div className={`${containerClass} w2o-reveal text-center`}>
        <h2 id="cta-title" className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
          {t('title')}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-base text-white/85 sm:text-lg">{t('body')}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <AuthLink
            mode="register"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-6 py-3 font-semibold text-[#1d4ed8] hover:bg-[#e7eefc]"
          >
            {t('primary')}
          </AuthLink>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/60 px-6 py-3 font-semibold text-white hover:bg-white/10"
          >
            {t('secondary')}
          </Link>
        </div>
      </div>
    </section>
  );
}
