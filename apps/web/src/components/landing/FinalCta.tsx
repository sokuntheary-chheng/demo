import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { containerClass } from './parts';

export default function FinalCta() {
  const t = useTranslations('Landing.cta');
  return (
    <section aria-labelledby="cta-title" className="px-4 pb-20 pt-4 sm:px-6 sm:pb-24">
      <div
        className={`${containerClass} w2o-reveal relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#0a2a52] via-[#1d4ed8] to-[#0f766e] px-6 py-14 text-center shadow-2xl shadow-brand/30 sm:px-10 sm:py-16`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{ backgroundImage: 'radial-gradient(rgb(255 255 255 / 0.5) 1px, transparent 1.3px)', backgroundSize: '22px 22px' }}
        />
        <div className="relative">
          <h2 id="cta-title" className="mx-auto max-w-2xl text-balance text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {t('title')}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base text-white/85 sm:text-lg">{t('body')}</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <AuthLink
              mode="register"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3 font-semibold text-[#0a2a52] shadow-lg hover:bg-brand-soft sm:w-auto"
            >
              {t('primary')}
              <Icon name="arrowRight" size={16} />
            </AuthLink>
            <Link
              href="/pricing"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/40 px-7 py-3 font-semibold text-white hover:bg-white/10 sm:w-auto"
            >
              {t('secondary')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
