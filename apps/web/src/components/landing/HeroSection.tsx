import { useTranslations } from 'next-intl';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { HERO_IMAGE, SECTION_IDS } from './content';
import { containerClass, Eyebrow, primaryButton, secondaryButton } from './parts';
import ProductShot from './ProductShot';

export default function HeroSection() {
  const t = useTranslations('Landing.hero');
  return (
    <section aria-labelledby="hero-title" className="bg-gradient-to-b from-brand-soft via-brand-soft/40 to-surface">
      <div className={`${containerClass} grid items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1fr_1.1fr] lg:gap-12 lg:py-20`}>
        <div className="w2o-float-soft">
          <div className="w2o-rise"><Eyebrow>{t('eyebrow')}</Eyebrow></div>
          <h1 id="hero-title" className="w2o-gradient-text mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]" style={{ animationDelay: '70ms, 0ms' }}>
            {t('title')}
          </h1>
          <p className="w2o-rise mt-5 max-w-xl text-base text-ink-soft sm:text-lg" style={{ animationDelay: '150ms' }}>{t('body')}</p>
          <div className="w2o-rise mt-7 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: '230ms' }}>
            <AuthLink mode="register" className={primaryButton}>
              {t('cta')}
            </AuthLink>
            <a href={`#${SECTION_IDS.how}`} className={secondaryButton}>
              {t('secondary')}
            </a>
          </div>
          <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-ink-soft">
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
        <div className="w2o-rise" style={{ animationDelay: '200ms' }}>
          <div className="w2o-float">
            <ProductShot file={HERO_IMAGE} alt={t('imageAlt')} priority sizes="(min-width: 1024px) 600px, 92vw" />
          </div>
        </div>
      </div>
    </section>
  );
}
