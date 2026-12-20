'use client';

import type { RunResultsView, RunSite, RunView } from '@where2open/contracts';
import { distanceM, radiusLabel } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useRunLive, useRunResults } from '../../lib/queries';
import { Badge, ErrorBox, Spinner } from '../ui';

const TOP = 5;
const SAME_PLACE_M = 250;

function radiusOf(run: RunView): string {
  return run.summary.radiusM ? radiusLabel(run.summary.radiusM) : '–';
}

function Column({ run, results }: { run: RunView; results: RunResultsView | undefined }) {
  const t = useTranslations('RadiusCompare');
  const active = run.status === 'queued' || run.status === 'running';
  const top = results?.sites.slice(0, TOP) ?? [];
  return (
    <section aria-labelledby={`col-${run.id}`} className="rounded-xl border border-line bg-surface p-4">
      <h2 id={`col-${run.id}`} className="text-lg font-semibold">
        {t('scoredWithin', { radius: radiusOf(run) })}
      </h2>
      <p className="text-sm text-muted">
        <Link href={`/analyses/${run.id}`} className="font-semibold text-brand">
          {run.name}
        </Link>
      </p>
      {active && (
        <p role="status" className="mt-3 text-ink-soft">
          {t('running', { percent: run.progress })}
        </p>
      )}
      {(run.status === 'failed' || run.status === 'cancelled') && (
        <p role="alert" className="mt-3 text-danger">
          {t('notFinished')}
        </p>
      )}
      {run.status === 'done' && top.length > 0 && (
        <ol className="mt-3 grid gap-1.5">
          {top.map((s) => (
            <li key={s.analysisId} className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">
                {s.rank}
              </span>
              <span className="min-w-0 flex-1 truncate">{s.khan ?? t('unknownArea')}</span>
              <span className="font-bold tabular-nums">{s.score ?? '–'}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function overlap(a: RunSite[], b: RunSite[]): number {
  return a.filter((x) => b.some((y) => distanceM(x, y) <= SAME_PLACE_M)).length;
}

export default function CompareRadii({ a, b }: { a: string; b: string }) {
  const t = useTranslations('RadiusCompare');
  const runA = useRunLive(a);
  const runB = useRunLive(b);
  const doneA = runA.data?.status === 'done';
  const doneB = runB.data?.status === 'done';
  const resA = useRunResults(a, doneA);
  const resB = useRunResults(b, doneB);

  if (runA.isPending || runB.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('loading')} />
      </div>
    );
  if (runA.isError || runB.isError || !runA.data || !runB.data)
    return (
      <div className="mx-auto max-w-xl p-6">
        <ErrorBox message={t('loadFailed')} />
      </div>
    );

  const topA = resA.data?.sites.slice(0, TOP) ?? [];
  const topB = resB.data?.sites.slice(0, TOP) ?? [];
  const ready = doneA && doneB && topA.length > 0 && topB.length > 0;
  const sameBest = ready && distanceM(topA[0]!, topB[0]!) <= SAME_PLACE_M;
  const both = ready ? overlap(topA, topB) : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('pageTitle')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Column run={runA.data} results={resA.data} />
        <Column run={runB.data} results={resB.data} />
      </div>

      {ready && (
        <section aria-labelledby="radius-verdict" className="rounded-xl border border-brand bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="radius-verdict" className="text-lg font-semibold">
              {t('summary')}
            </h2>
            <Badge tone="brand">{t('calculated')}</Badge>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>{sameBest ? t('sameBest') : t('differentBest')}</li>
            <li>{t('overlap', { n: both, k: Math.min(topA.length, topB.length) })}</li>
          </ul>
          <p className="mt-3 text-sm text-muted">{t('note')}</p>
        </section>
      )}

      <footer className="border-t border-line pt-3 text-sm">
        <Link href="/dashboard" className="font-semibold text-brand">
          <span aria-hidden>← </span>
          {t('toDashboard')}
        </Link>
      </footer>
    </div>
  );
}
