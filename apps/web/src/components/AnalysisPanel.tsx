'use client';

import { useTranslations } from 'next-intl';
import { confidenceText, evidenceText, flagText, scoreBand, type Translate } from '../lib/format';
import { FACTOR_KEYS, type AnalysisResult, type FactorKey } from '../lib/types';
import type { Site } from '../lib/sites';
import { useDisplay } from '../lib/use-display';
import ScoreBar from './charts/ScoreBar';
import { Badge, ErrorBox, Section, Spinner } from './ui';

export function FactorBar({ result, k }: { result: AnalysisResult; k: FactorKey }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const f = result.factors[k];
  const missing = f.status === 'missing';
  const flags = f.flags.map((x) => flagText(t, x)).filter(Boolean);
  const name = t(`Factors.${k}`);
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{name}</span>
        <span className="text-xs text-muted">
          {t('Analysis.weight', { weight: f.weight })}
          {missing ? t('Analysis.reNormalized') : ''}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <ScoreBar
          value={missing ? null : f.score}
          band={scoreBand(f.score)}
          label={t('Analysis.factorScore', { factor: name })}
          valueText={missing ? t('Analysis.leftOut') : t('Analysis.scoreText', { score: f.score ?? 0 })}
          className="flex-1"
        />
        <span className="w-14 text-right font-bold tabular-nums">
          {missing ? t('Common.noData') : t('Common.outOf100', { score: f.score ?? 0 })}
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-soft">{evidenceText(t, result, k, display.prefs.numberFormat)}</p>
      {flags.map((text) => (
        <p key={text} className="mt-0.5 text-xs text-amber">
          {text}
        </p>
      ))}
    </li>
  );
}

export function Nearby({ title, items }: { title: string; items: AnalysisResult['context']['competitors'] }) {
  const t = useTranslations();
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold text-ink-soft">{title}</h3>
      <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
        {items.map((p, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>{p.name ?? t('Analysis.unnamed', { kind: p.subcategory.replace('_', ' ') })}</span>
            <span className="tabular-nums text-muted">{p.distanceM} m</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Props {
  site: Site;
  selected: boolean;
  canSelectMore: boolean;
  onToggleSelect: () => void;
  onRemove: () => void;
  onRetry: () => void;
}

export default function AnalysisPanel({ site, selected, canSelectMore, onToggleSelect, onRemove, onRetry }: Props) {
  const t = useTranslations() as Translate;
  if (site.status === 'loading') {
    return (
      <Section title={t('Common.pin', { letter: site.letter })}>
        <Spinner label={t('Analysis.scoring')} />
      </Section>
    );
  }
  if (site.status === 'error' || !site.result) {
    return (
      <Section title={t('Common.pin', { letter: site.letter })}>
        <ErrorBox message={site.error ?? t('Workbench.scoreFailed')} onRetry={onRetry} />
        <button type="button" onClick={onRemove} className="mt-2 text-xs font-medium text-muted underline">
          {t('Analysis.removePin')}
        </button>
      </Section>
    );
  }

  const r = site.result;
  const band = scoreBand(r.total);
  const tone = r.confidence === 'high' ? 'teal' : r.confidence === 'medium' ? 'amber' : 'danger';

  return (
    <div className="space-y-3">
      <Section
        title={t('Common.pin', { letter: site.letter })}
        aside={
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-medium text-muted underline hover:text-danger"
          >
            {t('Common.remove')}
          </button>
        }
      >
        <p className="text-muted">
          {r.khan ? t('Analysis.khanName', { name: r.khan.name }) : t('Analysis.outsideKhans')} · {r.businessType.name}{' '}
          · {r.radiusM} m ·{' '}
          <span className="tabular-nums">
            {r.location.lat.toFixed(4)}, {r.location.lng.toFixed(4)}
          </span>
        </p>
        {r.label && (
          <p className="mt-2">
            <Badge tone="amber">{t('Analysis.demoBadge')}</Badge>{' '}
            <span className="font-semibold">{r.label.replace(/^Demo candidate:\s*/, '')}</span>
            <span className="ml-1 text-xs text-muted">{t('Analysis.demoNote')}</span>
          </p>
        )}
        <div className="mt-3 flex items-end gap-3">
          <p
            aria-label={
              r.total === null ? t('Analysis.noScoreLabel') : t('Analysis.suitabilityLabel', { score: r.total })
            }
            className="text-5xl font-extrabold leading-none tabular-nums"
          >
            {r.total ?? '–'}
            <span className="text-lg font-semibold text-muted">/100</span>
          </p>
          <div className="pb-1">
            <Badge tone={tone}>{t('Analysis.confidence', { level: r.confidence })}</Badge>
            <p className="mt-1 text-xs text-muted">{confidenceText(t, r.confidenceReason)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          <Badge tone="brand">{t('Analysis.calculated')}</Badge>{' '}
          {t('Analysis.calculatedNote', { model: r.modelVersion })}
        </p>
        <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 font-medium">
          <input
            type="checkbox"
            checked={selected}
            disabled={!selected && !canSelectMore}
            onChange={onToggleSelect}
            className="h-4 w-4 accent-teal"
          />
          {t('Analysis.includeInComparison')}{' '}
          {!selected && !canSelectMore && (
            <span className="text-xs font-normal text-muted">{t('Analysis.maxCompare')}</span>
          )}
        </label>
        {band === 'none' && <p className="mt-2 text-danger">{t('Analysis.noFactorData')}</p>}
      </Section>

      <Section title={t('Analysis.whyTitle')}>
        <ul className="divide-y divide-line">
          {FACTOR_KEYS.map((k) => (
            <FactorBar key={k} result={r} k={k} />
          ))}
        </ul>
      </Section>

      {r.warnings.length > 0 && (
        <Section title={t('Analysis.readBefore')}>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            {r.warnings.map((w) => (
              <li key={w.code}>{w.message}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('Analysis.nearbyTitle')}>
        <div className="space-y-3">
          <Nearby title={t('Analysis.nearestCompetitors')} items={r.context.competitors} />
          <Nearby title={t('Analysis.nearestMagnets')} items={r.context.customerMagnets} />
          {!r.context.competitors.length && !r.context.customerMagnets.length && (
            <p className="text-muted">{t('Analysis.noPlaces')}</p>
          )}
        </div>
      </Section>

      <Section title={t('Analysis.openDataUsed')} aside={<Badge tone="teal">{t('Analysis.openData')}</Badge>}>
        <ul className="space-y-2 text-xs text-ink-soft">
          {r.provenance.map((p) => (
            <li key={p.dataset}>
              <p>
                <span className="font-semibold">{p.dataset}</span>
                {t('Analysis.provenanceRest', { source: p.source, licence: p.licence ?? '', date: p.retrievedAt })}
              </p>
              {p.limitations && <p className="text-muted">{p.limitations}</p>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
