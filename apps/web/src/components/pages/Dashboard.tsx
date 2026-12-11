'use client';

import { WIZARD_STEPS, type RunView, type SubscriptionView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { billingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useDeleteRun, useRuns } from '../../lib/queries';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';
import DeleteDraftDialog from '../wizard/DeleteDraftDialog';
import UsageMeter from './UsageMeter';

const STATUS_TONE = {
  draft: 'amber',
  queued: 'amber',
  running: 'amber',
  done: 'teal',
  failed: 'danger',
  cancelled: 'neutral',
  archived: 'neutral',
} as const;

function RunRow({ run }: { run: RunView }) {
  const t = useTranslations('Dashboard');
  const remove = useDeleteRun();
  const active = run.status === 'queued' || run.status === 'running';
  const draft = run.status === 'draft';
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-3">
      <div className="min-w-0">
        <p className="truncate font-semibold">{run.name}</p>
        <p className="text-xs text-muted">
          {run.businessTypeName} ·{' '}
          {draft
            ? t('draftStep', { step: run.step, total: WIZARD_STEPS })
            : run.status === 'running'
              ? t('runningPercent', { percent: run.progress })
              : run.status === 'done' && run.bestScore !== null
                ? t('bestScore', { score: Math.round(run.bestScore) })
                : t(`status.${run.status}`)}{' '}
          · {t('updated', { date: new Date(run.updatedAt).toLocaleDateString() })}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={STATUS_TONE[run.status]}>{t(`status.${run.status}`)}</Badge>
        <Link
          href={draft ? `/analyses/${run.id}/edit` : `/analyses/${run.id}`}
          className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark"
        >
          {draft ? t('continue') : t('open')}
        </Link>
        {!active && <DeleteDraftDialog busy={remove.isPending} onConfirm={() => remove.mutate(run.id)} />}
      </div>
    </li>
  );
}

export default function Dashboard() {
  const t = useTranslations('Dashboard');
  const tp = useTranslations('Subscription');
  const { state } = useAuth();
  const name = state.status === 'signedIn' ? state.user.fullName : '';
  const [plan, setPlan] = useState<SubscriptionView | null>(null);
  const runs = useRuns();

  useEffect(() => {
    billingApi
      .subscription()
      .then(setPlan)
      .catch(() => setPlan(null));
  }, []);

  const items = runs.data ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted">{t('welcome', { name })}</p>
        </div>
        <Link
          href="/analyses/new"
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
        >
          {t('create')}
        </Link>
      </div>

      {plan && (
        <section aria-labelledby="dash-plan" className="rounded-xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="dash-plan" className="text-lg font-semibold">
              {t('plan', { plan: tp(`planNames.${plan.plan.code}`) })}
            </h2>
            <Link href="/subscription" className="font-semibold text-brand">
              {t('managePlan')}
            </Link>
          </div>
          <div className="mt-2 max-w-md">
            <UsageMeter usage={plan.usage} />
          </div>
        </section>
      )}

      <section aria-labelledby="dash-list" className="space-y-2">
        <h2 id="dash-list" className="text-lg font-semibold">
          {t('listTitle')}
        </h2>
        {runs.isPending && <Spinner label={t('loading')} />}
        {runs.isError && <ErrorBox message={t('loadFailed')} onRetry={() => void runs.refetch()} />}
        {runs.isSuccess && items.length === 0 && (
          <EmptyState title={t('emptyTitle')}>
            <p>{t('emptyBody')}</p>
            <Link href="/analyses/new" className="mt-3 inline-block font-semibold text-brand">
              {t('create')}
            </Link>
          </EmptyState>
        )}
        <ul className="grid gap-2">
          {items.map((run) => (
            <RunRow key={run.id} run={run} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="dash-steps" className="rounded-xl border border-line bg-white p-4">
        <h2 id="dash-steps" className="text-lg font-semibold">
          {t('stepsTitle')}
        </h2>
        <ol className="mt-2 grid gap-2 md:grid-cols-3">
          {(['s1', 's2', 's3'] as const).map((k, i) => (
            <li key={k} className="rounded-lg bg-canvas p-3">
              <span className="font-bold text-brand">{i + 1}.</span> {t(`steps.${k}`)}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
