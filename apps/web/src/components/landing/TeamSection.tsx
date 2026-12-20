import { useTranslations } from 'next-intl';
import { publicAssetExists } from '../../lib/public-asset';
import { anchorClass, SECTION_IDS } from './content';
import TeamGallery from './TeamGallery';
import { TEAM } from './team';

export default function TeamSection() {
  const t = useTranslations('Landing.team');
  const photoAvailable = Object.fromEntries(TEAM.map((m) => [m.id, publicAssetExists(m.photo)]));
  return (
    <div id={SECTION_IDS.team} aria-labelledby="team-title" role="group" className={`${anchorClass} mt-16`}>
      <h3 id="team-title" className="text-xl font-bold text-ink">
        {t('title')}
      </h3>
      <p className="mt-1 max-w-3xl text-muted">{t('body')}</p>
      <TeamGallery members={TEAM} photoAvailable={photoAvailable} />
    </div>
  );
}
