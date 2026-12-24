import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { LogoMark, LogoWordmark } from '../brand/Logo';
import Icon from '../shell/Icon';
import { SECTION_IDS } from './content';
import FeedbackButton from './FeedbackButton';
import { containerClass } from './parts';
import SparkleCluster, { type SparkleSpot } from './SparkleCluster';

const FOOTER_SPARKLES: readonly SparkleSpot[] = [
  { x: 3, y: 6, size: 22, seconds: 6 },
  { x: 24, y: 7, size: 10, seconds: 4.5, delay: -1 },
  { x: 49, y: 5, size: 13, seconds: 5, delay: -3, desktopOnly: true },
  { x: 74, y: 8, size: 9, seconds: 4, delay: -2, desktopOnly: true },
  { x: 94, y: 6, size: 26, seconds: 7, delay: -3 },
  { x: 99, y: 38, size: 12, seconds: 5.5, delay: -1, desktopOnly: true },
  { x: 1, y: 52, size: 13, seconds: 6, delay: -4, desktopOnly: true },
  { x: 36, y: 95, size: 10, seconds: 4.5, delay: -2 },
  { x: 62, y: 94, size: 18, seconds: 6.5, delay: -5 },
  { x: 79, y: 96, size: 9, seconds: 5, delay: -1, desktopOnly: true },
];

const linkClass = 'inline-flex min-h-9 items-center text-muted hover:text-brand-dark hover:underline dark:hover:text-brand';
const headingClass = 'text-sm font-bold uppercase tracking-wider text-ink';

export default function LandingFooter() {
  const t = useTranslations('Landing.footer');
  return (
    <footer className="relative z-10 border-t border-line bg-surface/60 px-4 backdrop-blur-md pb-8 pt-14 sm:px-6">
      <SparkleCluster spots={FOOTER_SPARKLES} />
      <div className={`${containerClass} relative grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]`}>
        <div className="sm:col-span-2 lg:col-span-1">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="h-9 w-auto" />
            <LogoWordmark className="text-xl" />
          </span>
          <p className="mt-4 max-w-xs text-muted">{t('tagline')}</p>
        </div>

        <nav aria-label={t('platform')}>
          <h2 className={headingClass}>{t('platform')}</h2>
          <ul className="mt-4 grid gap-0.5">
            <li><AuthLink mode="register" className={linkClass}>{t('explore')}</AuthLink></li>
            <li><a href={`#${SECTION_IDS.platform}`} className={linkClass}>{t('features')}</a></li>
            <li><Link href="/pricing" className={linkClass}>{t('pricing')}</Link></li>
          </ul>
        </nav>

        <nav aria-label={t('exploreGroup')}>
          <h2 className={headingClass}>{t('exploreGroup')}</h2>
          <ul className="mt-4 grid gap-0.5">
            <li><a href={`#${SECTION_IDS.audience}`} className={linkClass}>{t('audience')}</a></li>
          </ul>
        </nav>

        <nav aria-label={t('resources')}>
          <h2 className={headingClass}>{t('resources')}</h2>
          <ul className="mt-4 grid gap-0.5">
            <li><a href={`#${SECTION_IDS.faq}`} className={linkClass}>{t('faq')}</a></li>
            <li><FeedbackButton className={linkClass}>{t('feedback')}</FeedbackButton></li>
          </ul>
        </nav>

        <nav aria-label={t('legal')}>
          <h2 className={headingClass}>{t('legal')}</h2>
          <ul className="mt-4 grid gap-0.5">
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
      <div className={`${containerClass} relative mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-muted`}>
        <p>{t('copyright', { year: new Date().getFullYear() })}</p>
        <a
          href="#top"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink shadow-sm hover:bg-brand-soft"
        >
          <Icon name="arrowUp" size={16} />
          {t('backToTop')}
        </a>
      </div>
    </footer>
  );
}
