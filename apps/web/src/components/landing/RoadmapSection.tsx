import { useTranslations } from 'next-intl';
import { Badge } from '../ui';
import { anchorClass, ROADMAP_PREVIEW, SECTION_IDS } from './content';
import { floatDelay } from './parts';

export default function RoadmapSection() {
  const t = useTranslations('Landing.roadmap');
  const items = useTranslations('Roadmap.items');
  return (
    <div id={SECTION_IDS.roadmap} aria-labelledby="roadmap-title" role="group" className={`${anchorClass} mt-16`}>
      <h3 id="roadmap-title" className="text-xl font-bold text-ink">
        {t('title')}
      </h3>
      <p className="mt-1 max-w-3xl text-muted">{t('body')}</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ROADMAP_PREVIEW.map((item, i) => (
          <li key={item.key} data-float style={floatDelay(i)} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4">
            <span className="font-semibold text-ink">{items(`${item.key}.title`)}</span>
            <Badge tone={item.kind === 'concept' ? 'amber' : 'neutral'}>{t(item.kind)}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
