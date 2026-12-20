import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { ANCHORS, anchorClass, DATA_SOURCES, FACTORS, SECTION_IDS } from './content';
import { containerClass, sectionClass, SectionHeader } from './parts';

const FACTOR_COLOR: Record<(typeof FACTORS)[number]['key'], string> = {
  population: 'bg-brand',
  target: 'bg-teal',
  competition: 'bg-amber',
  accessibility: 'bg-ink-soft',
  facilities: 'bg-muted',
};

const TOTAL = FACTORS.reduce((sum, f) => sum + f.weight, 0);

export default function DataSection() {
  const t = useTranslations('Landing.data');
  return (
    <section id={SECTION_IDS.data} aria-labelledby="data-title" className={`${sectionClass} ${anchorClass} bg-canvas`}>
      <div className={containerClass}>
        <SectionHeader id="data-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />

        <div id={ANCHORS.methodology} className={`${anchorClass} mt-12`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xl font-bold text-ink">{t('factorsTitle')}</h3>
            <p className="text-sm text-muted">
              {t('factorsNote')} {t('weightTotal', { total: TOTAL })}
            </p>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={t('weightTotal', { total: TOTAL })}>
            {FACTORS.map((f) => (
              <span key={f.key} className={FACTOR_COLOR[f.key]} style={{ width: `${f.weight}%` }} />
            ))}
          </div>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {FACTORS.map((f) => (
              <li key={f.key} className="w2o-reveal w2o-lift rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${FACTOR_COLOR[f.key]}`} aria-hidden />
                  <span className="text-2xl font-extrabold text-ink">{f.weight}%</span>
                </div>
                <h4 className="mt-2 font-bold text-ink">{t(`factors.${f.key}.title`)}</h4>
                <p className="sr-only">{t('weightLabel', { weight: f.weight })}</p>
                <p className="mt-1 text-sm text-muted">{t(`factors.${f.key}.body`)}</p>
              </li>
            ))}
          </ul>
          <h3 className="mt-10 text-xl font-bold text-ink">{t('methodTitle')}</h3>
          <ul className="mt-4 grid gap-3 lg:grid-cols-3">
            {(['m1', 'm2', 'm3'] as const).map((m) => (
              <li key={m} className="flex gap-2 rounded-xl border border-line bg-surface p-4 text-ink-soft">
                <span className="mt-0.5 shrink-0 text-teal">
                  <Icon name="check" size={18} strokeWidth={2.4} />
                </span>
                {t(`method.${m}`)}
              </li>
            ))}
          </ul>
        </div>

        <div id={ANCHORS.sources} className={`${anchorClass} mt-12`}>
          <h3 className="text-xl font-bold text-ink">{t('sourcesTitle')}</h3>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {DATA_SOURCES.map((s) => (
              <li key={s.key} className="w2o-reveal w2o-lift rounded-xl border border-line bg-surface p-4">
                <h4 className="font-bold text-ink">{t(`sources.${s.key}.name`)}</h4>
                <p className="mt-1 text-muted">{t(`sources.${s.key}.what`)}</p>
                <p className="mt-1 text-sm text-ink-soft">{t(`sources.${s.key}.licence`)}</p>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline"
                >
                  {t('visit', { name: t(`sources.${s.key}.name`) })}
                  <Icon name="arrowRight" size={14} />
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">{t('inApp')}</p>
        </div>

        <aside
          id={ANCHORS.limitations}
          aria-labelledby="data-limits-title"
          className={`${anchorClass} w2o-reveal mt-12 rounded-xl border border-amber/40 bg-amber-soft p-5 sm:p-6`}
        >
          <h3 id="data-limits-title" className="text-lg font-bold text-amber">
            {t('disclaimerTitle')}
          </h3>
          <ul className="mt-3 grid gap-2">
            {(['l1', 'l2', 'l3'] as const).map((l) => (
              <li key={l} className="flex gap-2 text-ink">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                {t(`limits.${l}`)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-base text-ink">{t('disclaimer')}</p>
        </aside>
      </div>
    </section>
  );
}
