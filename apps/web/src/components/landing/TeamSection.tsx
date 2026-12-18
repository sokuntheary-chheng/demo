import { useTranslations } from 'next-intl';
import { publicAssetExists } from '../../lib/public-asset';
import { SECTION_IDS } from './content';
import { containerClass, sectionClass, SectionHeader } from './parts';
import TeamGallery from './TeamGallery';
import { TEAM } from './team';

export default function TeamSection() {
  const t = useTranslations('Landing.team');
  const photoAvailable = Object.fromEntries(TEAM.map((m) => [m.id, publicAssetExists(m.photo)]));
  return (
    <section id={SECTION_IDS.team} aria-labelledby="team-title" className={`${sectionClass} bg-canvas`}>
      <div className={containerClass}>
        <SectionHeader id="team-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <TeamGallery members={TEAM} photoAvailable={photoAvailable} />
      </div>
    </section>
  );
}
