'use client';

import { RUN_STATUSES, WIZARD_STEPS, type RunStatus, type RunView, type SubscriptionView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError, billingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  useArchiveRun,
  useBusinessTypes,
  useDeleteRun,
  useRerunRun,
  useRestoreRun,
  useRuns,
  useRunsSummary,
} from '../../lib/queries';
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

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function RunRow({ run }: { run: RunView }) {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const remove = useDeleteRun();
  const archive = useArchiveRun();
  const restore = useRestoreRun();
  const rerun = useRerunRun();
  const [message, setMessage] = useState<string | null>(null);
  const active = run.status === 'queued' || run.status === 'running';
  const draft = run.status === 'draft';
  const finished = ['done', 'failed', 'cancelled'].includes(run.status);

  async function runAgain() {
    setMessage(null);
    try {
      const next = await rerun.mutateAsync(run.id);
      router.push(`/analyses/${next.id}`);
    } catch (e) {
      setMessage(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? t('quotaUsed') : t('actionFailed'));
    }
  }

  const detail = draft
    ? t('draftStep', { step: run.step, total: WIZARD_STEPS })
    : run.status === 'running'
      ? t('runningPercent', { percent: run.progress })
      : run.status === 'done' && run.bestScore !== null
        ? t(run.kind === 'evaluate' ? 'yourScore' : 'bestScore', { score: Math.round(run.bestScore) })
        : t(`status.${run.status}`);

  return (
    <li className="rounded-lg border border-line bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {run.name}
            {run.kind === 'evaluate' && (
              <span className="ml-2 align-middle">
                <Badge tone="brand">{t('kindEvaluate')}</Badge>
              </span>
            )}
          </p>
          <p className="text-xs text-muted">
            {run.businessTypeName} · {detail} · {t('updated', { date: new Date(run.updatedAt).toLocaleDateString() })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[run.status]}>{t(`status.${run.status}`)}</Badge>
          <Link
            href={draft ? `/analyses/${run.id}/edit` : `/analyses/${run.id}`}
            className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark"
          >
            {draft ? t('continue') : t('open')}
          </Link>
          {finished && (
            <button
              type="button"
              disabled={rerun.isPending}
              onClick={() => void runAgain()}
              className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold hover:bg-brand-soft disabled:opacity-60"
            >
              {t('rerun')}
            </button>
          )}
          {finished && (
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => archive.mutate(run.id)}
              className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold hover:bg-brand-soft disabled:opacity-60"
            >
              {t('archive')}
            </button>
          )}
          {run.status === 'archived' && (
            <button
              type="button"
              disabled={restore.isPending}
              onClick={() => restore.mutate(run.id)}
              className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold hover:bg-brand-soft disabled:opacity-60"
            >
              {t('restore')}
            </button>
          )}
          {!active && <DeleteDraftDialog busy={remove.isPending} onConfirm={() => remove.mutate(run.id)} />}
        </div>
      </div>
      {message && (
        <p role="alert" className="mt-2 text-danger">
          {message}{' '}
          {message === t('quotaUsed') && (
            <Link href="/subscription" className="font-semibold text-brand">
              {t('managePlan')}
            </Link>
          )}
        </p>
      )}
    </li>
  );
}

function Tiles() {
  const t = useTranslations('Dashboard');
  const summary = useRunsSummary();
  if (!summary.data) return null;
  const s = summary.data.byStatus;
  const tiles: Array<[string, number]> = [
    [t('tiles.total'), summary.data.total],
    [t('tiles.inProgress'), s.queued + s.running],
    [t('tiles.done'), s.done],
    [t('tiles.drafts'), s.draft],
    [t('tiles.failed'), s.failed],
  ];
  return (
    <ul aria-label={t('tiles.label')} className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {tiles.map(([label, value]) => (
        <li key={label} className="rounded-xl border border-line bg-white p-3">
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted">{label}</p>
        </li>
      ))}
    </ul>
  );
}

export default function Dashboard() {
  const t = useTranslations('Dashboard');
  const tp = useTranslations('Subscription');
  const { state } = useAuth();
  const name = state.status === 'signedIn' ? state.user.fullName : '';
  const [plan, setPlan] = useState<SubscriptionView | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | RunStatus>('');
  const [typeId, setTypeId] = useState('');
  const [sort, setSort] = useState<'updated' | 'name' | 'score'>('updated');
  const types = useBusinessTypes();
  const search = useDebounced(q.trim(), 300);
  const runs = useRuns({ q: search, status, businessTypeId: typeId, sort });

  useEffect(() => {
    billingApi
      .subscription()
      .then(setPlan)
      .catch(() => setPlan(null));
  }, []);

  const items = runs.data ?? [];
  const filtered = Boolean(search || status || typeId);

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted">{t('welcome', { name })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/evaluate"
            className="rounded-lg border border-line bg-white px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('evaluate')}
          </Link>
          <Link
            href="/analyses/new"
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
          >
            {t('create')}
          </Link>
        </div>
      </div>

      <Tiles />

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

      <section aria-labelledby="dash-list" className="space-y-3">
        <h2 id="dash-list" className="text-lg font-semibold">
          {t('listTitle')}
        </h2>
        <form
          role="search"
          aria-label={t('filters.label')}
          onSubmit={(e) => e.preventDefault()}
          className="grid gap-2 md:grid-cols-[2fr_1fr_1fr_1fr]"
        >
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('filters.search')}</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('filters.searchPlaceholder')}
              className="rounded-lg border border-line bg-white px-3 py-2"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('filters.status')}</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | RunStatus)}
              className="rounded-lg border border-line bg-white px-3 py-2"
            >
              <option value="">{t('filters.anyStatus')}</option>
              {RUN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('filters.type')}</span>
            <select
              value={typeId}
              onChange={(e) => setTypeId(e.target.value)}
              className="rounded-lg border border-line bg-white px-3 py-2"
            >
              <option value="">{t('filters.anyType')}</option>
              {types.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('filters.sort')}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as 'updated' | 'name' | 'score')}
              className="rounded-lg border border-line bg-white px-3 py-2"
            >
              <option value="updated">{t('filters.sortUpdated')}</option>
              <option value="name">{t('filters.sortName')}</option>
              <option value="score">{t('filters.sortScore')}</option>
            </select>
          </label>
        </form>

        {runs.isPending && <Spinner label={t('loading')} />}
        {runs.isError && <ErrorBox message={t('loadFailed')} onRetry={() => void runs.refetch()} />}
        {runs.isSuccess && items.length === 0 && !filtered && (
          <EmptyState title={t('emptyTitle')}>
            <p>{t('emptyBody')}</p>
            <Link href="/analyses/new" className="mt-3 inline-block font-semibold text-brand">
              {t('create')}
            </Link>
          </EmptyState>
        )}
        {runs.isSuccess && items.length === 0 && filtered && (
          <EmptyState title={t('noMatchTitle')}>
            <button
              type="button"
              onClick={() => {
                setQ('');
                setStatus('');
                setTypeId('');
              }}
              className="font-semibold text-brand"
            >
              {t('clearFilters')}
            </button>
          </EmptyState>
        )}
        <ul className="grid gap-2" aria-live="polite">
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
