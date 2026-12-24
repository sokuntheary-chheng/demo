import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { HERO_IMAGE } from './content';
import { containerClass, ctaButton } from './parts';
import ProductShot from './ProductShot';
import SparkleCluster, { type SparkleSpot } from './SparkleCluster';

const TITLE_SPARKLES: readonly SparkleSpot[] = [
  { x: -3, y: 6, size: 30, seconds: 6 },
  { x: 7, y: -34, size: 13, seconds: 4.5, delay: -1 },
  { x: 16, y: 104, size: 10, seconds: 5, delay: -2, desktopOnly: true },
  { x: 103, y: 12, size: 26, seconds: 7, delay: -3 },
  { x: 92, y: -38, size: 12, seconds: 4, delay: -2 },
  { x: 105, y: 88, size: 16, seconds: 5.5, delay: -1 },
  { x: 33, y: -46, size: 9, seconds: 5, delay: -4, desktopOnly: true },
  { x: 70, y: 116, size: 12, seconds: 6, delay: -3, desktopOnly: true },
  { x: 52, y: -56, size: 20, seconds: 6.5, delay: -2 },
  { x: -6, y: 70, size: 12, seconds: 4.5, delay: -5, desktopOnly: true },
  { x: 24, y: 118, size: 18, seconds: 7, delay: -1, desktopOnly: true },
];

const fieldLabel = 'text-[11px] font-bold uppercase tracking-wider text-ink-soft';
const fieldControl =
  'mt-0.5 w-full min-w-0 truncate rounded-md bg-transparent text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

const highlight = { hl: (chunks: ReactNode) => <span className="w2o-shimmer-text">{chunks}</span> };

export default function HeroSection() {
  const t = useTranslations('Landing.hero');
  const businessId = useId();
  const locationId = useId();
  return (
    <section aria-labelledby="hero-title" className="w2o-backdrop relative">
      <div className={`${containerClass} px-4 pb-14 pt-12 text-center sm:px-6 sm:pb-16 sm:pt-16 lg:pt-20`}>
        <div className="mx-auto flex max-w-4xl flex-col items-center">
          <p className="w2o-rise text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">{t('tagline')}</p>
          <span
            className="w2o-rise mt-3 inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft shadow-sm"
            style={{ animationDelay: '40ms' }}
          >
            <Icon name="pin" size={14} />
            {t('eyebrow')}
          </span>
          <div className="relative mt-6 w-full">
            <SparkleCluster spots={TITLE_SPARKLES} />
            <h1
              id="hero-title"
              className="relative text-balance text-5xl font-extrabold tracking-tight text-ink sm:text-6xl lg:text-[4.25rem] lg:leading-[1.08]"
            >
              <span className="w2o-rise block" style={{ animationDelay: '70ms' }}>
                {t.rich('titleLead', highlight)}
              </span>
              <span className="w2o-rise block" style={{ animationDelay: '150ms' }}>
                {t.rich('titleAccent', highlight)}
              </span>
            </h1>
          </div>
          <p className="w2o-rise mt-6 max-w-2xl text-balance text-base text-ink-soft sm:text-lg" style={{ animationDelay: '210ms' }}>
            {t.rich('body', { accent: (chunks) => <span className="font-medium text-brand-dark dark:text-brand">{chunks}</span> })}
          </p>

          <div
            className="w2o-rise mt-9 grid w-full max-w-3xl gap-2 rounded-3xl border border-line bg-surface p-2 text-left shadow-xl shadow-brand/15 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-center sm:rounded-full sm:pl-6"
            style={{ animationDelay: '250ms' }}
          >
            <div className="flex items-center gap-3 px-3 py-2 sm:px-0">
              <span className="text-brand-dark dark:text-brand">
                <Icon name="search" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <label htmlFor={businessId} className={`${fieldLabel} block`}>
                  {t('businessLabel')}
                </label>
                <input
                  id={businessId}
                  type="text"
                  autoComplete="off"
                  placeholder={t('businessPlaceholder')}
                  className={`${fieldControl} placeholder:text-muted`}
                />
              </div>
            </div>
            <span aria-hidden className="hidden h-9 w-px bg-line sm:block" />
            <div className="flex items-center gap-3 border-t border-line px-3 py-2 sm:border-t-0 sm:px-0 sm:pl-4">
              <span className="text-brand-dark dark:text-brand">
                <Icon name="pin" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <label htmlFor={locationId} className={`${fieldLabel} block`}>
                  {t('locationLabel')}
                </label>
                <input id={locationId} readOnly defaultValue={t('locationValue')} className={fieldControl} />
              </div>
            </div>
            <AuthLink mode="register" className={`${ctaButton} w-full sm:ml-2 sm:w-auto sm:py-3.5`}>
              {t('cta')}
              <span className="w2o-arrow">
                <Icon name="arrowRight" size={16} />
              </span>
            </AuthLink>
          </div>

          <ul className="w2o-rise mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-ink-soft" style={{ animationDelay: '300ms' }}>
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
        <div className="w2o-rise mx-auto mt-12 max-w-5xl text-left" style={{ animationDelay: '240ms' }}>
          <ProductShot file={HERO_IMAGE} alt={t('imageAlt')} priority sizes="(min-width: 1024px) 1024px, 92vw" />
        </div>
      </div>
    </section>
  );
}
