'use client';

import type { KhanSummaryItem } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { useSangkatDetail } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import { Badge, ErrorBox, Section, Spinner } from '../ui';
import RecommendationBlock from './RecommendationBlock';

const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

interface Props {
  level: 'sangkat' | 'khan';
  selectedId: string;
  businessType: string | undefined;
  khan: KhanSummaryItem | undefined;
  onClose: () => void;
  onShowSangkats: (khanCode: string) => void;
}

function SangkatCard({ pcode, businessType }: { pcode: string; businessType: string | undefined }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const detail = useSangkatDetail(pcode, businessType);
  const n = (v: number | null | undefined) => (v === null || v === undefined ? t('Common.noData') : display.number(v));

  if (detail.isPending) return <Spinner label={t('Common.loading')} />;
  if (detail.isError || !detail.data) return <ErrorBox message={t('Areas.card.failed')} onRetry={() => void detail.refetch()} />;

  const { sangkat: s, categories, roads, signal, recommendation, limitations, meta } = detail.data;
  const tone = s.dataCoverage === 'High' ? 'teal' : s.dataCoverage === 'Medium' ? 'amber' : 'danger';
  return (
    <div className="space-y-3">
      <div>
        <p className="text-lg font-bold">
          {s.name}
          {s.nameKm ? <span lang="km" className="ml-2 text-base font-normal text-muted">{s.nameKm}</span> : null}
        </p>
        <p className="text-sm text-muted">{t('SiteArea.khan', { khan: s.khan.name ?? s.khan.code })}</p>
        <p className="mt-1 text-xs text-muted">{s.khan.note}</p>
      </div>
      <ul className="space-y-0.5 text-sm text-ink-soft">
        <li>{t('SiteArea.population', { population: n(s.population) })}</li>
        <li>{t('SiteArea.density', { density: n(s.densityPerKm2) })}</li>
        <li>{t('SiteArea.places', { places: n(s.places), per10k: n(s.placesPer10k) })}</li>
        <li>{t('SiteArea.roadKm', { km: n(roads.km) })}</li>
      </ul>
      <p className="text-xs">
        <Badge tone={tone}>{t('SiteArea.coverage', { level: t(`SiteArea.level.${s.dataCoverage}`) })}</Badge>{' '}
        {s.dataCoverage === 'Low' && <span className="text-danger">{t('SiteArea.coverageLow')}</span>}
      </p>
      {signal && (
        <div className="rounded-lg border border-line px-3 py-2">
          <p className="font-medium">{t(`SiteArea.signal.${signal.level}`)}</p>
          {signal.expectedPlaces !== null && (
            <p className="text-sm text-ink-soft">
              {t('SiteArea.signalNumbers', { places: n(signal.places), expected: n(signal.expectedPlaces), rate: n(signal.cityPer10k) })}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">{t('SiteArea.signalDisclaimer')}</p>
        </div>
      )}
      {recommendation && <RecommendationBlock recommendation={recommendation} />}
      <div>
        <h3 className="text-xs font-semibold text-ink-soft">{t('Areas.card.categories')}</h3>
        <ul className="mt-1 space-y-0.5 text-sm">
          {categories.slice(0, 10).map((c) => (
            <li key={c.subcategory} className="flex justify-between gap-2">
              <span>{c.subcategory.replace(/_/g, ' ')}</span>
              <span className="tabular-nums text-muted">
                {n(c.count)} · {t('Areas.card.perTenK', { per10k: n(c.per10k) })}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {roads.byType.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-ink-soft">{t('Areas.card.roads')}</h3>
          <ul className="mt-1 space-y-0.5 text-sm">
            {roads.byType.map((r) => (
              <li key={r.type} className="flex justify-between gap-2">
                <span>{ROAD_CLASSES.includes(r.type) ? t(`SiteArea.roadClass.${r.type}`) : r.type}</span>
                <span className="tabular-nums text-muted">{n(r.km)} km</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted">
        {limitations.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p className="text-xs text-muted">{meta.attribution}</p>
    </div>
  );
}

function KhanCard({ khan, onShowSangkats }: { khan: KhanSummaryItem; onShowSangkats: (code: string) => void }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const n = (v: number | null) => (v === null ? t('Common.noData') : display.number(v));
  return (
    <div className="space-y-3">
      <p className="text-lg font-bold">{t('SiteArea.khan', { khan: khan.name })}</p>
      <p className="text-sm text-muted">{t('Areas.card.sangkatCount', { count: khan.sangkatCount })}</p>
      <ul className="space-y-0.5 text-sm text-ink-soft">
        <li>{t('SiteArea.population', { population: n(khan.population) })}</li>
        <li>{t('SiteArea.density', { density: n(khan.densityPerKm2) })}</li>
        <li>{t('SiteArea.places', { places: n(khan.places), per10k: n(khan.placesPer10k) })}</li>
        <li>{t('SiteArea.roadKm', { km: n(khan.roadKm) })}</li>
      </ul>
      <p className="text-xs text-muted">
        {t('Areas.card.coverageMix', { high: khan.coverage.High, medium: khan.coverage.Medium, low: khan.coverage.Low })}
      </p>
      {khan.signal && (
        <div className="rounded-lg border border-line px-3 py-2">
          <p className="font-medium">{t(`SiteArea.signal.${khan.signal.level}`)}</p>
          <p className="mt-1 text-xs text-muted">{t('SiteArea.signalDisclaimer')}</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => onShowSangkats(khan.khanCode)}
        className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-canvas"
      >
        {t('Areas.card.showSangkats')}
      </button>
    </div>
  );
}

export default function AreaCard({ level, selectedId, businessType, khan, onClose, onShowSangkats }: Props) {
  const t = useTranslations() as Translate;
  return (
    <Section
      title={t('Areas.card.title')}
      aside={
        <button type="button" onClick={onClose} className="rounded-md border border-line px-2 py-0.5 text-xs font-semibold hover:bg-canvas">
          {t('Areas.card.close')}
        </button>
      }
    >
      {level === 'sangkat' ? (
        <SangkatCard pcode={selectedId} businessType={businessType} />
      ) : khan ? (
        <KhanCard khan={khan} onShowSangkats={onShowSangkats} />
      ) : null}
    </Section>
  );
}
