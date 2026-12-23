'use client';

import type { ReportData, ReportSite } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useDisplay } from '../../lib/use-display';
import PairBars from '../charts/PairBars';
import { Badge, Section } from '../ui';

const tone = (c: string) => (c === 'high' ? 'teal' : c === 'medium' ? 'amber' : 'danger');

function SiteBlock({ site }: { site: ReportSite }) {
  const t = useTranslations('Report');
  const display = useDisplay();
  const factors = useTranslations('Factors');
  const conf = useTranslations('Run.confidence');
  const near = site.catchments.find((c) => c.radiusM === 500);
  const wide = site.catchments.find((c) => c.radiusM === 1000);
  const fmt = (n: number | null | undefined) => (n === null || n === undefined ? t('noData') : display.number(n));
  const title = site.rank === 0 ? t('yourLocation') : t('siteTitle', { rank: site.rank });
  return (
    <details className="rounded-xl border border-line bg-surface p-4" open={site.rank <= 1}>
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold">
        <span>
          {title} <span className="font-normal text-muted">· {site.khan ?? t('unknownArea')}</span>
        </span>
        <span className="flex items-center gap-2">
          <Badge tone={tone(site.confidence)}>{conf(site.confidence)}</Badge>
          <span className="text-2xl font-extrabold">{site.score ?? '–'}</span>
        </span>
      </summary>
      <p className="mt-2 text-sm text-muted">
        {site.lat.toFixed(5)}, {site.lng.toFixed(5)} · {site.confidenceReason}
      </p>
      <ul className="mt-3 grid gap-3">
        {site.factors.map((f) => (
          <li key={f.key}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{factors(f.key)}</span>
              <span className="text-xs text-muted">{t('weight', { weight: f.weight })}</span>
            </div>
            <div
              role="meter"
              aria-label={factors(f.key)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={f.score ?? undefined}
              className="mt-1 flex items-center gap-2"
            >
              <svg aria-hidden width="100%" height="8" className="flex-1">
                <rect width="100%" height="8" rx="4" className="fill-canvas" />
                {f.score !== null && (
                  <rect
                    width={`${Math.max(1, f.score)}%`}
                    height="8"
                    rx="4"
                    className={f.score >= 65 ? 'fill-teal' : f.score >= 45 ? 'fill-brand' : 'fill-amber'}
                  />
                )}
              </svg>
              <span className="w-16 text-right font-bold tabular-nums">
                {f.score === null ? t('noData') : `${f.score}/100`}
              </span>
            </div>
            <p className="text-xs text-ink-soft">{f.evidence}</p>
          </li>
        ))}
      </ul>
      {near && wide && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <PairBars
            title={t('residents')}
            rows={[
              { label: '500 m', value: near.residents, text: fmt(near.residents) },
              { label: '1 km', value: wide.residents, text: fmt(wide.residents) },
            ]}
          />
          <PairBars
            tone="danger"
            title={t('per10k')}
            rows={[
              { label: '500 m', value: near.competitorsPer10k, text: fmt(near.competitorsPer10k) },
              { label: '1 km', value: wide.competitorsPer10k, text: fmt(wide.competitorsPer10k) },
            ]}
          />
        </div>
      )}
      {site.area && (
        <div className="mt-3 rounded-lg border border-line bg-canvas p-3">
          <h3 className="text-xs font-semibold text-ink-soft">
            {t('areaTitle', { name: site.area.name })}
            {site.area.khan ? ` · ${site.area.khan}` : ''}
          </h3>
          <p className="mt-0.5 text-xs text-muted">{t('areaContext', { coverage: site.area.coverage })}</p>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-xs">
            <dt>{t('areaResidents')}</dt>
            <dd className="tabular-nums">{fmt(site.area.population)}</dd>
            <dt>{t('areaPlaces')}</dt>
            <dd className="tabular-nums">{fmt(site.area.places)}</dd>
            <dt>{t('areaPer10k')}</dt>
            <dd className="tabular-nums">{fmt(site.area.placesPer10k)}</dd>
            <dt>{t('areaRoadKm')}</dt>
            <dd className="tabular-nums">{fmt(site.area.roadKm)}</dd>
          </dl>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted">
            {site.area.signal && <li>{site.area.signal}</li>}
            {site.area.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
            <li>{site.area.khanNote}</li>
          </ul>
        </div>
      )}
      {site.competitors.length > 0 && (
        <div className="mt-3">
          <h3 className="text-xs font-semibold text-ink-soft">{t('nearest')}</h3>
          <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
            {site.competitors.map((c, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{c.name ?? t('unnamed')}</span>
                <span className="tabular-nums text-muted">{c.distanceM} m</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {site.warnings.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
          {site.warnings.map((w) => (
            <li key={w.code}>{w.message}</li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** The frozen report, as a page. The same view is used for the owner's preview and for a shared link. */
export default function ReportView({ report }: { report: ReportData }) {
  const t = useTranslations('Report');
  const display = useDisplay();
  const factors = useTranslations('Factors');
  const cells = report.run.cells;
  const all = report.yourLocation ? [report.yourLocation, ...report.sites] : report.sites;
  const e = report.existing;
  return (
    <div className="space-y-4">
      <Section title={t('about')}>
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {(
            [
              [t('business'), report.business.name],
              [t('type'), report.business.type],
              [
                t('area'),
                report.run.district
                  ? `${report.run.district}, ${report.run.city}`
                  : t('wholeCity', { city: report.run.city }),
              ],
              [t('radius'), `${report.run.radiusM ?? '–'} m`],
              [t('kind'), report.run.kind === 'evaluate' ? t('kindEvaluate') : t('kindSearch')],
              [t('finished'), report.run.completedAt ? report.run.completedAt.slice(0, 10) : '–'],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line py-1">
              <dt className="text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {report.business.description && (
          <p className="mt-3 rounded-lg bg-canvas p-3 text-ink-soft">
            <span className="font-semibold text-ink">{t('description')}</span> {report.business.description}
          </p>
        )}
        {cells && (
          <p className="mt-3 text-ink-soft">
            {t('howFound', {
              total: display.number(cells.total),
              water: display.number(cells.water),
              noRoad: display.number(cells.noRoad),
              kept: display.number(cells.kept),
              scored: display.number(cells.scored),
            })}
          </p>
        )}
        {report.run.weights && (
          <p className="mt-1 text-ink-soft">
            {t('weights', {
              list: Object.entries(report.run.weights)
                .map(([k, v]) => `${factors(k)} ${v}%`)
                .join(', '),
            })}
          </p>
        )}
      </Section>

      <Section title={t('keyResults')}>
        {report.yourLocation && e && (
          <p className="font-semibold">
            {t('yours', { score: e.score ?? '–', better: e.betterAlternatives, best: e.bestAlternativeScore ?? '–' })}
          </p>
        )}
        {all.length === 0 && <p className="text-muted">{t('noSites')}</p>}
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-xs uppercase text-muted">
              <th className="py-1 pr-3">{t('col.rank')}</th>
              <th className="py-1 pr-3">{t('col.district')}</th>
              <th className="py-1 pr-3">{t('col.score')}</th>
              <th className="py-1">{t('col.confidence')}</th>
            </tr>
          </thead>
          <tbody>
            {all.map((s) => (
              <tr key={`${s.rank}-${s.lat}-${s.lng}`} className="border-t border-line">
                <td className="py-1.5 pr-3 font-semibold">{s.rank === 0 ? t('you') : `#${s.rank}`}</td>
                <td className="py-1.5 pr-3">{s.khan ?? t('unknownArea')}</td>
                <td className="py-1.5 pr-3 font-bold tabular-nums">{s.score ?? '–'}</td>
                <td className="py-1.5">{s.confidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <section aria-labelledby="report-sites" className="space-y-3">
        <h2 id="report-sites" className="text-lg font-semibold">
          {t('sitesTitle')}
        </h2>
        {all.map((s) => (
          <SiteBlock key={`${s.rank}-${s.lat}-${s.lng}`} site={s} />
        ))}
      </section>

      <Section title={t('sourcesTitle')} aside={<Badge tone="teal">{t('openData')}</Badge>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-muted">
                <th className="py-1 pr-3">{t('src.dataset')}</th>
                <th className="py-1 pr-3">{t('src.source')}</th>
                <th className="py-1 pr-3">{t('src.licence')}</th>
                <th className="py-1">{t('src.retrieved')}</th>
              </tr>
            </thead>
            <tbody>
              {report.sources.map((s) => (
                <tr key={s.dataset} className="border-t border-line align-top">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                    {s.dataset}
                    {s.limitations && <span className="block text-xs font-normal text-muted">{s.limitations}</span>}
                  </th>
                  <td className="py-1.5 pr-3">{s.source}</td>
                  <td className="py-1.5 pr-3">{s.licence ?? '–'}</td>
                  <td className="py-1.5 tabular-nums">{s.retrievedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="mt-4 font-semibold">{t('limitsTitle')}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-soft">
          {report.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
