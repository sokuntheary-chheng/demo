import { useTranslations } from 'next-intl';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { HERO_IMAGE, SECTION_IDS } from './content';
import { containerClass, Eyebrow, primaryButton, secondaryButton } from './parts';
import ProductShot from './ProductShot';

export default function HeroSection() {
  const t = useTranslations('Landing.hero');
  return (
    <section aria-labelledby="hero-title" className="bg-gradient-to-b from-brand-soft/60 to-surface">
      <div className={`${containerClass} px-4 pb-14 pt-12 text-center sm:px-6 sm:pb-16 sm:pt-16 lg:pt-20`}>
        <div className="mx-auto flex max-w-3xl flex-col items-center">
          <div className="w2o-rise">
            <Eyebrow>{t('eyebrow')}</Eyebrow>
          </div>
          <h1
            id="hero-title"
            className="w2o-gradient-text mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]"
            style={{ animationDelay: '70ms, 0ms' }}
          >
            {t('title')}
          </h1>
          <p className="w2o-rise mt-5 max-w-2xl text-balance text-base text-ink-soft sm:text-lg" style={{ animationDelay: '120ms' }}>
            {t('body')}
          </p>
          <div className="w2o-rise mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row" style={{ animationDelay: '180ms' }}>
            <AuthLink mode="register" className={`${primaryButton} w-full sm:w-auto`}>
              {t('cta')}
            </AuthLink>
            <a href={`#${SECTION_IDS.platform}`} className={`${secondaryButton} w-full sm:w-auto`}>
              {t('secondary')}
            </a>
          </div>
          <ul className="w2o-rise mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-ink-soft" style={{ animationDelay: '240ms' }}>
            {(['c1', 'c2', 'c3'] as const).map((k) => (
              <li key={k} className="inline-flex items-center gap-1.5">
                <span className="text-teal">
                  <Icon name="check" size={16} strokeWidth={2.4} />
                </span>
                {t(`chips.${k}`)}
              </li>
            ))}
          </ul>
        </div>
        <div className="w2o-rise mx-auto mt-12 max-w-5xl text-left" style={{ animationDelay: '200ms' }}>
          <ProductShot file={HERO_IMAGE} alt={t('imageAlt')} priority sizes="(min-width: 1024px) 1024px, 92vw" />
        </div>
      </div>
    </section>
  );
}
