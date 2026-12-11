'use client';

import type { AdminUpgradeRequestView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { billingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import { EmptyState, ErrorBox, Spinner } from '../ui';

function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function RequestRow({ request, onDone }: { request: AdminUpgradeRequestView; onDone: () => void }) {
  const t = useTranslations() as Translate;
  const [expiresAt, setExpiresAt] = useState(inDays(30));
  const [note, setNote] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(false);
    try {
      await action();
      onDone();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-line bg-white p-4">
      <p className="font-semibold">
        {request.user.fullName} <span className="font-normal text-muted">· {request.user.email}</span>
      </p>
      <p className="text-muted">
        {t('Admin.wants', {
          from: t(`Subscription.planNames.${request.currentPlanCode}`),
          to: t(`Subscription.planNames.${request.planCode}`),
          date: new Date(request.createdAt).toLocaleDateString(),
        })}
      </p>
      {request.message && <p className="mt-1 rounded-lg bg-canvas p-2">{request.message}</p>}
      <div className="mt-3 grid gap-2 md:grid-cols-[auto_1fr_auto_auto] md:items-end">
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.expires')}</span>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.note')}</span>
          <input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <button
          type="button"
          disabled={busy || !expiresAt}
          onClick={() => run(() => billingApi.approve(request.id, { expiresAt, note: note || undefined }))}
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('Admin.approve')}
        </button>
        <button
          type="button"
          disabled={busy || !note.trim()}
          title={t('Admin.rejectNeedsNote')}
          onClick={() => run(() => billingApi.reject(request.id, note.trim()))}
          className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger hover:bg-danger-soft disabled:opacity-60"
        >
          {t('Admin.reject')}
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorBox message={t('Admin.failed')} />
        </div>
      )}
    </li>
  );
}

export default function Admin() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const allowed = state.status === 'signedIn' && state.user.role !== 'user';
  const [items, setItems] = useState<AdminUpgradeRequestView[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    billingApi
      .adminRequests('pending')
      .then(setItems)
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  if (state.status !== 'signedIn') return null;
  if (!allowed)
    return (
      <div className="p-6">
        <ErrorBox message={t('Admin.noAccess')} />
      </div>
    );

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('Admin.title')}</h1>
      <h2 className="text-lg font-semibold">{t('Admin.queue')}</h2>
      {failed && <ErrorBox message={t('Admin.failed')} onRetry={load} />}
      {!items && !failed && <Spinner label={t('Common.loading')} />}
      {items?.length === 0 && <EmptyState title={t('Admin.empty')} />}
      <ul className="grid gap-3">
        {items?.map((r) => (
          <RequestRow key={r.id} request={r} onDone={load} />
        ))}
      </ul>
    </div>
  );
}
