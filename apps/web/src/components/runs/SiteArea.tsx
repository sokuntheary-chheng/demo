'use client';

import type { SiteAreaView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { useInsight } from '../../lib/queries';
import type { AnalysisResult } from '../../lib/types';
import { useDisplay } from '../../lib/use-display';
import RecommendationBlock from '../areas/RecommendationBlock';
import { Badge, ErrorBox, Section, Spinner } from '../ui';

const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

function AreaCard({ area, result }: { area: SiteAreaView; result: AnalysisResult }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const n = (value: number | null) => (value === null ? t('Common.noData') : display.number(value));
  const osmKhan = result.khan?.name ?? null;
  const differs = osmKhan !== null && area.khan.name !== null && osmKhan !== area.khan.name;
  const signal = area.signal;
  const tone = area.dataCoverage === 'High' ? 'teal' : area.dataCoverage === 'Medium' ? 'amber' : 'danger';

  return (
    <div className="space-y-2">
      <p className="font-semibold">
        {area.name}
        {area.nameKm ? <span lang="km" className="ml-2 font-normal text-muted">{area.nameKm}</span> : null}
        <span className="font-normal text-muted"> · {t('SiteArea.khan', { khan: area.khan.name ?? area.khan.code })}</span>
      </p>
      {differs && <p className="text-xs text-amber">{t('SiteArea.khanDiffers', { osm: osmKhan, cod: area.khan.name ?? '' })}</p>}
      <ul className="space-y-0.5 text-sm text-ink-soft">
        <li>{t('SiteArea.population', { population: n(area.population) })}</li>
        <li>{t('SiteArea.density', { density: n(area.densityPerKm2) })}</li>
        <li>{t('SiteArea.places', { places: n(area.places), per10k: n(area.placesPer10k) })}</li>
        <li>{t('SiteArea.roadKm', { km: n(area.roadKm) })}</li>
      </ul>
      <p className="text-xs">
        <Badge tone={tone}>{t('SiteArea.coverage', { level: t(`SiteArea.level.${area.dataCoverage}`) })}</Badge>{' '}
        {area.dataCoverage === 'Low' && <span className="text-danger">{t('SiteArea.coverageLow')}</span>}
      </p>
      {signal && (
        <div className="rounded-lg border border-line px-3 py-2">
          <h3 className="text-xs font-semibold text-ink-soft">{t('SiteArea.signalTitle', { type: area.signalFor ?? '' })}</h3>
          <p className="font-medium">{t(`SiteArea.signal.${signal.level}`)}</p>
          {signal.expectedPlaces !== null && (
            <p className="text-sm text-ink-soft">
              {t('SiteArea.signalNumbers', { places: n(signal.places), expected: n(signal.expectedPlaces), rate: n(signal.cityPer10k) })}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">{t('SiteArea.signalDisclaimer')}</p>
        </div>
      )}
      {area.recommendation && <RecommendationBlock recommendation={area.recommendation} />}
      <p className="text-xs text-muted">{area.attribution}</p>
      <ul className="space-y-0.5 text-xs text-muted">
        {area.provenance.map((p) => (
          <li key={p.dataset}>
            <span className="font-semibold">{p.dataset}</span>
            {t('Analysis.provenanceRest', { source: p.source, licence: p.licence ?? '', date: p.retrievedAt })}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SiteArea({ analysisId, result }: { analysisId: string; result: AnalysisResult }) {
  const t = useTranslations() as Translate;
  const insight = useInsight(analysisId);
  const data = insight.data;
  const className = (value: string | null) => (value && ROAD_CLASSES.includes(value) ? t(`SiteArea.roadClass.${value}`) : (value ?? ''));

  return (
    <Section title={t('SiteArea.title')} aside={<Badge tone="brand">{t('SiteArea.contextOnly')}</Badge>}>
      {insight.isPending && <Spinner label={t('Common.loading')} />}
      {insight.isError && <ErrorBox message={t('SiteArea.failed')} onRetry={() => void insight.refetch()} />}
      {data && (
        <div className="space-y-4">
          <div>
            <h3 className="text-xs font-semibold text-ink-soft">{t('SiteArea.roadTitle')}</h3>
            <p>
              {data.road.distanceM === null
                ? t('SiteArea.roadNone', { radius: data.road.searchRadiusM })
                : t('SiteArea.roadNearest', {
                    distance: data.road.distanceM,
                    roadClass: className(data.road.roadClass),
                    name: data.road.name ?? t('SiteArea.unnamed'),
                  })}
            </p>
            <p className="text-xs text-muted">{t('SiteArea.roadNote')}</p>
          </div>

          {data.competitors.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-ink-soft">{t('SiteArea.competitorsTitle')}</h3>
              <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
                {data.competitors.map((c, i) => (
                  <li key={`${c.name ?? c.subcategory}-${i}`}>
                    {c.name ?? t('Analysis.unnamed', { kind: c.subcategory.replace('_', ' ') })} ·{' '}
                    {t('SiteArea.awayM', { distance: c.distanceM })} ·{' '}
                    {c.road.distanceM === null
                      ? t('SiteArea.noRoadNear', { radius: data.road.searchRadiusM })
                      : t('SiteArea.roadAway', { distance: c.road.distanceM, roadClass: className(c.road.roadClass) })}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-ink-soft">{t('SiteArea.areaTitle')}</h3>
            {data.area ? <AreaCard area={data.area} result={result} /> : <p className="text-muted">{t('SiteArea.outside')}</p>}
          </div>
        </div>
      )}
    </Section>
  );
}
