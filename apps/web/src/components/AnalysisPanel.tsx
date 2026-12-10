'use client';

import { CONFIDENCE_TEXT, evidenceText, FACTOR_LABEL, flagText, scoreBand } from '../lib/format';
import { FACTOR_KEYS, type AnalysisResult, type FactorKey } from '../lib/types';
import type { Site } from '../lib/sites';
import { Badge, ErrorBox, Section, Spinner } from './ui';

const BAND_COLOR = { high: 'bg-teal', mid: 'bg-brand', low: 'bg-amber', none: 'bg-line' } as const;

function FactorBar({ result, k }: { result: AnalysisResult; k: FactorKey }) {
  const f = result.factors[k];
  const missing = f.status === 'missing';
  const flags = f.flags.map(flagText).filter(Boolean);
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{FACTOR_LABEL[k]}</span>
        <span className="text-xs text-muted">weight {f.weight}%{missing ? ', re-normalized' : ''}</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <div
          role="meter"
          aria-label={`${FACTOR_LABEL[k]} score`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={f.score ?? undefined}
          aria-valuetext={missing ? 'left out, no usable data' : `${f.score} out of 100`}
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-canvas"
        >
          {!missing && <div className={`h-full rounded-full ${BAND_COLOR[scoreBand(f.score)]}`} style={{ width: `${f.score}%` }} />}
        </div>
        <span className="w-14 text-right font-bold tabular-nums">{missing ? 'no data' : `${f.score}/100`}</span>
      </div>
      <p className="mt-1 text-xs text-ink-soft">{evidenceText(result, k)}</p>
      {flags.map((t) => (
        <p key={t} className="mt-0.5 text-xs text-amber">{t}</p>
      ))}
    </li>
  );
}

function Nearby({ title, items }: { title: string; items: AnalysisResult['context']['competitors'] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold text-ink-soft">{title}</h3>
      <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
        {items.map((p, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>{p.name ?? `Unnamed ${p.subcategory.replace('_', ' ')}`}</span>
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
  if (site.status === 'loading') {
    return (
      <Section title={`Pin ${site.letter}`}>
        <Spinner label="Scoring this point from open data…" />
      </Section>
    );
  }
  if (site.status === 'error' || !site.result) {
    return (
      <Section title={`Pin ${site.letter}`}>
        <ErrorBox message={site.error ?? 'This point could not be scored.'} onRetry={onRetry} />
        <button type="button" onClick={onRemove} className="mt-2 text-xs font-medium text-muted underline">Remove this pin</button>
      </Section>
    );
  }

  const r = site.result;
  const band = scoreBand(r.total);
  const tone = r.confidence === 'high' ? 'teal' : r.confidence === 'medium' ? 'amber' : 'danger';

  return (
    <div className="space-y-3">
      <Section
        title={`Pin ${site.letter}`}
        aside={<button type="button" onClick={onRemove} className="text-xs font-medium text-muted underline hover:text-danger">Remove</button>}
      >
        <p className="text-muted">
          {r.khan ? `${r.khan.name} khan` : 'Outside the mapped khans'} · {r.businessType.name} · {r.radiusM} m ·{' '}
          <span className="tabular-nums">{r.location.lat.toFixed(4)}, {r.location.lng.toFixed(4)}</span>
        </p>
        {r.label && (
          <p className="mt-2">
            <Badge tone="amber">Demo candidate</Badge> <span className="font-semibold">{r.label.replace(/^Demo candidate:\s*/, '')}</span>
            <span className="ml-1 text-xs text-muted">: a reference point for the demonstration, not a listing or a recommendation.</span>
          </p>
        )}
        <div className="mt-3 flex items-end gap-3">
          <p aria-label={r.total === null ? 'No score' : `Suitability ${r.total} out of 100`} className="text-5xl font-extrabold leading-none tabular-nums">
            {r.total ?? '–'}
            <span className="text-lg font-semibold text-muted">/100</span>
          </p>
          <div className="pb-1">
            <Badge tone={tone}>{r.confidence} confidence</Badge>
            <p className="mt-1 text-xs text-muted">{CONFIDENCE_TEXT[r.confidenceReason] ?? ''}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          <Badge tone="brand">Calculated</Badge> suitability from open data, model {r.modelVersion}. It is not a prediction of sales, profit or success.
        </p>
        <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 font-medium">
          <input type="checkbox" checked={selected} disabled={!selected && !canSelectMore} onChange={onToggleSelect} className="h-4 w-4 accent-teal" />
          Include in comparison {!selected && !canSelectMore && <span className="text-xs font-normal text-muted">(4 is the maximum)</span>}
        </label>
        {band === 'none' && <p className="mt-2 text-danger">No factor had usable data, so there is no score.</p>}
      </Section>

      <Section title="Why this score">
        <ul className="divide-y divide-line">
          {FACTOR_KEYS.map((k) => (
            <FactorBar key={k} result={r} k={k} />
          ))}
        </ul>
      </Section>

      {r.warnings.length > 0 && (
        <Section title="Read before relying on this">
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            {r.warnings.map((w) => (
              <li key={w.code}>{w.message}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Nearby places">
        <div className="space-y-3">
          <Nearby title="Nearest competitors" items={r.context.competitors} />
          <Nearby title="Nearest customer-magnet places" items={r.context.customerMagnets} />
          {!r.context.competitors.length && !r.context.customerMagnets.length && <p className="text-muted">No mapped places in range.</p>}
        </div>
      </Section>

      <Section title="Open data used" aside={<Badge tone="teal">Open data</Badge>}>
        <ul className="space-y-2 text-xs text-ink-soft">
          {r.provenance.map((p) => (
            <li key={p.dataset}>
              <p>
                <span className="font-semibold">{p.dataset}</span>: {p.source}, {p.licence}, retrieved {p.retrievedAt}
              </p>
              {p.limitations && <p className="text-muted">{p.limitations}</p>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
