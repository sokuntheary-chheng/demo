import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { LogoMark } from '../brand/Logo';
import { ANCHORS, SECTION_IDS } from './content';
import FeedbackButton from './FeedbackButton';
import { containerClass } from './parts';

const linkClass = 'inline-flex min-h-9 items-center text-white/75 hover:text-white hover:underline';
const headingClass = 'text-sm font-bold uppercase tracking-wide text-white';

export default function LandingFooter() {
  const t = useTranslations('Landing.footer');
  return (
    <footer className="bg-[#0A2A52] px-4 py-12 text-white sm:px-6">
      <div className={`${containerClass} grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]`}>
        <div className="sm:col-span-2 lg:col-span-1">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="h-9 w-auto" />
            <span className="text-xl font-extrabold tracking-tight">
              Where2<span className="text-[#8dc2ff]">OPEN</span>
            </span>
          </span>
          <p className="mt-3 max-w-xs text-white/75">{t('tagline')}</p>
        </div>

        <nav aria-label={t('platform')}>
          <h2 className={headingClass}>{t('platform')}</h2>
          <ul className="mt-3 grid gap-0.5">
            <li><AuthLink mode="register" className={linkClass}>{t('explore')}</AuthLink></li>
            <li><a href={`#${SECTION_IDS.platform}`} className={linkClass}>{t('features')}</a></li>
            <li><a href={`#${SECTION_IDS.how}`} className={linkClass}>{t('how')}</a></li>
            <li><Link href="/pricing" className={linkClass}>{t('pricing')}</Link></li>
          </ul>
        </nav>

        <nav aria-label={t('exploreGroup')}>
          <h2 className={headingClass}>{t('exploreGroup')}</h2>
          <ul className="mt-3 grid gap-0.5">
            <li><a href={`#${SECTION_IDS.audience}`} className={linkClass}>{t('audience')}</a></li>
            <li><a href={`#${ANCHORS.methodology}`} className={linkClass}>{t('methodology')}</a></li>
            <li><a href={`#${SECTION_IDS.team}`} className={linkClass}>{t('team')}</a></li>
            <li><a href={`#${SECTION_IDS.roadmap}`} className={linkClass}>{t('roadmap')}</a></li>
          </ul>
        </nav>

        <nav aria-label={t('resources')}>
          <h2 className={headingClass}>{t('resources')}</h2>
          <ul className="mt-3 grid gap-0.5">
            <li><a href={`#${SECTION_IDS.faq}`} className={linkClass}>{t('faq')}</a></li>
            <li><FeedbackButton className={linkClass}>{t('feedback')}</FeedbackButton></li>
            <li><a href={`#${ANCHORS.sources}`} className={linkClass}>{t('sources')}</a></li>
            <li><a href={`#${ANCHORS.limitations}`} className={linkClass}>{t('limitations')}</a></li>
          </ul>
        </nav>

        <nav aria-label={t('legal')}>
          <h2 className={headingClass}>{t('legal')}</h2>
          <ul className="mt-3 grid gap-0.5">
            <li><Link href="/privacy" className={linkClass}>{t('privacy')}</Link></li>
            <li><Link href="/terms" className={linkClass}>{t('terms')}</Link></li>
            <li>
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t('osm')}
              </a>
            </li>
            <li>
              <a href="https://www.worldpop.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t('worldpop')}
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className={`${containerClass} mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-6 text-sm text-white/70`}>
        <p>{t('copyright', { year: new Date().getFullYear() })}</p>
        <a href="#top" className="hover:text-white hover:underline">
          {t('backToTop')}
        </a>
      </div>
    </footer>
  );
}
