'use client';

import { SUBSCRIPTION_STATUSES } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiRequestError, billingApi, type AdminSubscriptionRow } from '../../lib/api';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { PAYMENT_TONE, formatDate, formatMoney } from '../subscription/format';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

const input = 'rounded-lg border border-line bg-surface px-3 py-2';
const btn = 'rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold hover:bg-brand-soft disabled:opacity-60';

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

function Events({ id }: { id: string }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const events = useQuery({ queryKey: ['admin', 'sub-events', id], queryFn: () => billingApi.subscriptionEvents(id) });
  if (events.isPending) return <Spinner label={t('Common.loading')} />;
  if (events.isError) return <ErrorBox message={t('Admin.failed')} />;
  return (
    <ol className="mt-2 grid gap-1 border-l-2 border-line pl-3 text-sm">
      {events.data.map((e) => (
        <li key={e.id}>
          <span className="font-medium">{e.type}</span> <span className="text-muted">{formatDate(e.createdAt, locale)}</span>
          {typeof e.data.note === 'string' && e.data.note && <span className="text-muted"> · {e.data.note}</span>}
        </li>
      ))}
    </ol>
  );
}

function Row({ row, onChanged }: { row: AdminSubscriptionRow; onChanged: () => void }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: (action: 'suspend' | 'expire' | 'extend' | 'reactivate') =>
      billingApi.subscriptionAction(row.id, {
        action,
        note: note.trim(),
        ...(endsAt ? { expiresAt: new Date(`${endsAt}T00:00:00+07:00`).toISOString() } : {}),
      }),
    onSuccess: () => {
      setError(null);
      setNote('');
      onChanged();
    },
    onError: (e) => setError(e instanceof ApiRequestError && e.status === 422 ? t('Admin.subs.noteRequired') : t('Admin.failed')),
  });
  const ready = note.trim().length > 0;
  const confirm = (action: 'suspend' | 'expire') => (
    <ConfirmDialog
      trigger={t(`Admin.subs.actions.${action}`)}
      triggerClassName="rounded-lg border border-danger/40 px-3 py-1.5 font-semibold text-danger hover:bg-danger-soft"
      title={t(`Admin.subs.actions.${action}Title`)}
      body={ready ? t('Admin.subs.actions.confirmBody', { user: row.user.email }) : t('Admin.subs.noteRequired')}
      confirmLabel={t(`Admin.subs.actions.${action}`)}
      cancelLabel={t('Common.cancel')}
      busy={!ready}
      onConfirm={() => act.mutate(action)}
    />
  );
  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">
            {row.user.fullName} <span className="font-normal text-muted">· {row.user.email}</span>
          </p>
          <p className="text-sm text-muted">
            {row.planName}
            {row.billingPeriod && ` · ${t(`Subscription.period.${row.billingPeriod}`)}`} · {formatDate(row.startsAt, locale)} → {formatDate(row.expiresAt, locale)}
            {row.agreedPrice !== null && ` · ${formatMoney(row.agreedPrice, row.currency, locale)}`}
            {row.cancelAtPeriodEnd && ` · ${t('Subscription.subStatus.nonRenewing')}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={row.status === 'active' ? 'teal' : row.status === 'suspended' ? 'danger' : 'neutral'}>{t(`Subscription.subStatus.${row.status}`)}</Badge>
          <Badge tone={PAYMENT_TONE[row.paymentStatus]}>{t(`Subscription.payment.${row.paymentStatus}`)}</Badge>
          <button type="button" aria-expanded={open} className={btn} onClick={() => setOpen(!open)}>
            {open ? t('Subscription.requests.hide') : t('Subscription.requests.details')}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-3 grid gap-3 border-t border-line pt-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-ink-soft">{t('Admin.subs.noteRequiredLabel')}</span>
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={input} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-medium text-ink-soft">{t('Admin.subs.newEnd')}</span>
              <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={input} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {row.status === 'active' && (
              <>
                <button type="button" className={btn} disabled={!ready || !endsAt || act.isPending} onClick={() => act.mutate('extend')}>
                  {t('Admin.subs.actions.extend')}
                </button>
                {confirm('suspend')}
                {confirm('expire')}
              </>
            )}
            {row.status === 'suspended' && (
              <button type="button" className={btn} disabled={!ready || act.isPending} onClick={() => act.mutate('reactivate')}>
                {t('Admin.subs.actions.reactivate')}
              </button>
            )}
          </div>
          {error && <ErrorBox message={error} />}
          <Events id={row.id} />
        </div>
      )}
    </li>
  );
}

export default function SubscriptionsTab() {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [filters, setFilters] = useState<{ status?: string; plan?: string; period?: string; expiringInDays?: string; q?: string; page: number }>({ page: 1 });
  const [search, setSearch] = useState('');
  const overview = useQuery({ queryKey: ['admin', 'sub-overview'], queryFn: billingApi.adminOverview });
  const list = useQuery({
    queryKey: ['admin', 'subscriptions', filters],
    queryFn: () => billingApi.adminSubscriptions({ ...filters, pageSize: 10 }),
  });
  const set = (patch: object) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const o = overview.data;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t('Admin.subs.overviewTitle')}</h2>
      {overview.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => overview.refetch()} />}
      {o && (
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <Tile label={t('Admin.subs.tiles.activePaid')} value={o.activePaid} />
          <Tile label={t('Admin.subs.tiles.free')} value={o.free} />
          <Tile label={t('Admin.subs.tiles.business')} value={o.business} />
          <Tile label={t('Admin.subs.tiles.enterprise')} value={o.enterprise} />
          <Tile label={t('Admin.subs.tiles.monthly')} value={o.monthly} />
          <Tile label={t('Admin.subs.tiles.yearly')} value={o.yearly} />
          <Tile label={t('Admin.subs.tiles.pending')} value={o.pendingRequests} />
          <Tile label={t('Admin.subs.tiles.awaitingPayment')} value={o.awaitingPayment} />
          <Tile label={t('Admin.subs.tiles.expiring')} value={o.expiringSoon} />
        </div>
      )}
      <h2 className="text-lg font-semibold">{t('Admin.subs.listTitle')}</h2>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: search.trim() || undefined });
        }}
      >
        <input aria-label={t('Admin.subs.search')} placeholder={t('Admin.subs.search')} value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
        <select aria-label={t('Admin.subs.status')} value={filters.status ?? ''} onChange={(e) => set({ status: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.allStatuses')}</option>
          {SUBSCRIPTION_STATUSES.filter((s) => s !== 'pending').map((s) => (
            <option key={s} value={s}>{t(`Subscription.subStatus.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t('Subscription.form.plan')} value={filters.plan ?? ''} onChange={(e) => set({ plan: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.paidPlans')}</option>
          {['business', 'enterprise'].map((s) => (
            <option key={s} value={s}>{t(`Subscription.planNames.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t('Subscription.fact.billing')} value={filters.period ?? ''} onChange={(e) => set({ period: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.anyPeriod')}</option>
          <option value="monthly">{t('Subscription.period.monthly')}</option>
          <option value="yearly">{t('Subscription.period.yearly')}</option>
        </select>
        <select aria-label={t('Admin.subs.expiring')} value={filters.expiringInDays ?? ''} onChange={(e) => set({ expiringInDays: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.anyEnd')}</option>
          <option value="14">{t('Admin.subs.expiringIn', { days: 14 })}</option>
          <option value="30">{t('Admin.subs.expiringIn', { days: 30 })}</option>
        </select>
        <button type="submit" className={btn}>{t('Admin.subs.apply')}</button>
      </form>
      {list.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => list.refetch()} />}
      {list.isPending && <Spinner label={t('Common.loading')} />}
      {list.data?.items.length === 0 && <EmptyState title={t('Admin.none')} />}
      <ul className="grid gap-2">
        {list.data?.items.map((row) => (
          <Row key={row.id} row={row} onChanged={() => void client.invalidateQueries({ queryKey: ['admin'] })} />
        ))}
      </ul>
      {list.data && list.data.total > list.data.pageSize && (
        <div className="flex items-center gap-2">
          <button type="button" className={btn} disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>{t('Admin.subs.prev')}</button>
          <span className="text-sm text-muted">{t('Admin.subs.pageOf', { page: filters.page, pages })}</span>
          <button type="button" className={btn} disabled={filters.page >= pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}>{t('Admin.subs.next')}</button>
        </div>
      )}
    </div>
  );
}
