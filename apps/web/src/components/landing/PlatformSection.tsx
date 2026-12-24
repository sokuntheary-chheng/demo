import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { publicAssetExists } from '../../lib/public-asset';
import { anchorClass, FEATURES, PRODUCT_IMAGE_DIR, SECTION_IDS } from './content';
import FeatureCarousel from './FeatureCarousel';
import { containerClass, sectionClass, SectionHeader } from './parts';
import ProductShot from './ProductShot';
import ShotLightbox from './ShotLightbox';

export default function PlatformSection() {
  const t = useTranslations('Landing.platform');
  const cards = FEATURES.map((feature) => (
    <article
      key={feature.key}
      id={feature.anchor}
      className={`${anchorClass} w2o-card group flex w-full flex-col overflow-hidden`}
    >
      <ShotLightbox
        src={publicAssetExists(`${PRODUCT_IMAGE_DIR}/${feature.image}`) ? `${PRODUCT_IMAGE_DIR}/${feature.image}` : null}
        alt={t(`items.${feature.key}.alt`)}
      >
        <ProductShot
          file={feature.image}
          alt={t(`items.${feature.key}.alt`)}
          framed={false}
          sizes="(min-width: 1024px) 400px, 90vw"
        />
      </ShotLightbox>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold text-ink">{t(`items.${feature.key}.title`)}</h3>
        <p className="mt-1 text-muted">{t(`items.${feature.key}.body`)}</p>
        <ul className="mt-4 grid gap-2 text-sm">
          {(['b1', 'b2'] as const).map((b) => (
            <li key={b} className="flex gap-2 text-ink-soft">
              <span className="mt-0.5 shrink-0 text-teal">
                <Icon name="check" size={16} strokeWidth={2.4} />
              </span>
              {t(`items.${feature.key}.${b}`)}
            </li>
          ))}
        </ul>
      </div>
    </article>
  ));
  return (
    <section id={SECTION_IDS.platform} aria-labelledby="platform-title" className={`${sectionClass} ${anchorClass} w2o-backdrop`}>
      <div className={containerClass}>
        <SectionHeader id="platform-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <FeatureCarousel items={cards} anchors={FEATURES.map((f) => f.anchor)} />
      </div>
    </section>
  );
}
