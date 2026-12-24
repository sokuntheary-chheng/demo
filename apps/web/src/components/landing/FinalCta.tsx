import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { containerClass, MovingArrow } from './parts';

const dots = 'radial-gradient(rgb(255 255 255 / 0.55) 1px, transparent 1.4px)';
const dotMask = (at: string) => `radial-gradient(circle at ${at}, #000 0%, transparent 62%)`;

export default function FinalCta() {
  const t = useTranslations('Landing.cta');
  return (
    <section aria-labelledby="cta-title" className="px-4 py-16 sm:px-6 sm:py-20">
      <div
        className={`${containerClass} w2o-reveal relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a2350] via-[#1c4fd0] to-[#2b86ee] px-6 py-14 text-center shadow-2xl shadow-[#1c4fd0]/30 sm:px-10 sm:py-16`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage: dots,
            backgroundSize: '14px 14px',
            maskImage: `${dotMask('0% 100%')}, ${dotMask('100% 0%')}`,
            WebkitMaskImage: `${dotMask('0% 100%')}, ${dotMask('100% 0%')}`,
          }}
        />
        <svg
          aria-hidden
          viewBox="0 0 1200 420"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
          stroke="rgb(255 255 255 / 0.13)"
          strokeWidth="1.2"
        >
          <path d="M-20 300C120 280 170 360 260 420" />
          <path d="M-20 330C100 320 140 390 210 430" />
          <path d="M60 140C160 150 190 230 300 250C380 264 400 330 470 430" />
          <path d="M900 -20C930 70 1010 90 1040 170C1065 240 1130 250 1220 240" />
          <path d="M960 -20C990 60 1060 80 1090 150C1112 210 1160 225 1220 215" />
          <path d="M1040 -20C1062 40 1120 60 1220 70" />
        </svg>
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm">
            <Icon name="rocket" size={14} />
            {t('badge')}
          </span>
          <h2 id="cta-title" className="mx-auto mt-6 max-w-2xl text-balance text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
            {t('title')}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base text-white/85 sm:text-lg">{t('body')}</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <AuthLink
              mode="register"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 font-semibold text-[#0a2350] shadow-lg hover:bg-brand-soft sm:w-auto"
            >
              {t('primary')}
              <MovingArrow size={16} />
            </AuthLink>
            <Link
              href="/pricing"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-white/30 bg-white/10 px-6 py-3 font-semibold text-white backdrop-blur-sm hover:bg-white/20 sm:w-auto"
            >
              {t('secondary')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
