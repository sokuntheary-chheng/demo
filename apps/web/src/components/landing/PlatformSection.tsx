import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { FEATURES, SECTION_IDS } from './content';
import { containerClass, sectionClass, SectionHeader } from './parts';
import ProductShot from './ProductShot';

export default function PlatformSection() {
  const t = useTranslations('Landing.platform');
  return (
    <section id={SECTION_IDS.platform} aria-labelledby="platform-title" className={sectionClass}>
      <div className={containerClass}>
        <SectionHeader id="platform-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <div className="mt-14 grid gap-16 sm:gap-20">
          {FEATURES.map((feature, i) => (
            <article key={feature.key} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
              <div className={`${i % 2 === 1 ? 'lg:order-2 w2o-reveal-right' : 'w2o-reveal-left'}`}>
                <ProductShot file={feature.image} alt={t(`items.${feature.key}.alt`)} />
              </div>
              <div className={i % 2 === 1 ? 'w2o-reveal-left' : 'w2o-reveal-right'}>
                <span className="w2o-bob grid h-11 w-11 place-items-center rounded-lg bg-brand-soft text-brand-dark dark:text-brand">
                  <Icon name={feature.icon} size={22} />
                </span>
                <h3 className="mt-4 text-2xl font-bold text-ink">{t(`items.${feature.key}.title`)}</h3>
                <p className="mt-2 text-base text-muted">{t(`items.${feature.key}.body`)}</p>
                <ul className="mt-4 grid gap-2">
                  {(['b1', 'b2', 'b3'] as const).map((b) => (
                    <li key={b} className="flex gap-2 text-ink-soft">
                      <span className="mt-0.5 shrink-0 text-teal">
                        <Icon name="check" size={18} strokeWidth={2.4} />
                      </span>
                      {t(`items.${feature.key}.${b}`)}
                    </li>
                  ))}
                </ul>
                {(() => {
                  const cta = 'mt-5 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline';
                  const label = (
                    <>
                      {t(`items.${feature.key}.cta`)}
                      <Icon name="arrowRight" size={16} />
                    </>
                  );
                  return feature.href === '/register' ? (
                    <AuthLink mode="register" className={cta}>
                      {label}
                    </AuthLink>
                  ) : (
                    <Link href={feature.href} className={cta}>
                      {label}
                    </Link>
                  );
                })()}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
