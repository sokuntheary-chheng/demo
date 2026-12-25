'use client';

import type { RunResultsView, RunView } from '@where2open/contracts';
import { radiusLabel } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { Badge, Section } from '../ui';

/** Shows where a finished analysis comes from: the exact open datasets, the owner's own choices, and the model. */
export default function DataUsedCard({ run, results }: { run: RunView; results: RunResultsView }) {
  const t = useTranslations('Run.dataUsed');
  const radius = run.summary.radiusM;
  const scored = run.summary.cells?.scored;

  return (
    <Section title={t('title')} aside={<Badge tone="teal">{t('openHeading')}</Badge>}>
      <p className="text-sm text-ink-soft">{t('intro')}</p>

      <div className="mt-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{t('yours')}</h3>
        <ul className="mt-1 flex flex-wrap gap-2 text-xs">
          {radius ? <li><Badge tone="brand">{t('radius', { radius: radiusLabel(radius) })}</Badge></li> : null}
          {results.modelVersion ? <li><Badge>{t('model', { model: results.modelVersion })}</Badge></li> : null}
          {scored ? <li><Badge>{t('sites', { count: scored })}</Badge></li> : null}
        </ul>
      </div>

      <div className="mt-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{t('openHeading')}</h3>
        {results.provenance.length === 0 ? (
          <p className="mt-1 text-sm text-muted">{t('none')}</p>
        ) : (
          <ul className="mt-2 grid gap-3 md:grid-cols-2">
            {results.provenance.map((p) => (
              <li key={p.dataset} className="rounded-lg border border-line bg-canvas p-3 text-sm">
                <p className="font-semibold">{t.has(`names.${p.dataset}`) ? t(`names.${p.dataset}`) : p.dataset}</p>
                {t.has(`usage.${p.dataset}`) && (
                  <p className="mt-0.5 text-xs text-ink-soft">
                    <span className="font-medium">{t('usedFor')}:</span> {t(`usage.${p.dataset}`)}
                  </p>
                )}
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                  <dt className="text-muted">{t('source')}</dt>
                  <dd className="min-w-0 break-words">{p.source}</dd>
                  <dt className="text-muted">{t('licence')}</dt>
                  <dd>{p.licence ?? '–'}</dd>
                  <dt className="text-muted">{t('version')}</dt>
                  <dd>{p.version ?? '–'}</dd>
                </dl>
                <p className="mt-1 text-xs text-muted">{t('retrieved', { date: p.retrievedAt })}</p>
                {p.limitations && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-medium text-brand">{t('limits')}</summary>
                    <p className="mt-1 text-ink-soft">{p.limitations}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-4 text-xs text-ink-soft">{t('classes')}</p>
      <p className="mt-1 text-xs text-muted">{t('streets')}</p>
    </Section>
  );
}
