import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import Icon from '../shell/Icon';
import { Badge } from '../ui';
import { ROADMAP_PREVIEW, SECTION_IDS } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

export default function RoadmapSection() {
  const t = useTranslations('Landing.roadmap');
  const items = useTranslations('Roadmap.items');
  return (
    <section id={SECTION_IDS.roadmap} aria-labelledby="roadmap-title" className={sectionClass}>
      <div className={containerClass}>
        <SectionHeader id="roadmap-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ROADMAP_PREVIEW.map((item, i) => (
            <li key={item.key} data-float style={floatDelay(i)} className="w2o-lift flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4">
              <span className="font-semibold text-ink">{items(`${item.key}.title`)}</span>
              <Badge tone={item.kind === 'concept' ? 'amber' : 'neutral'}>{t(item.kind)}</Badge>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center">
          <Link href="/roadmap" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline">
            {t('all')}
            <Icon name="arrowRight" size={16} />
          </Link>
        </p>
      </div>
    </section>
  );
}
