'use client';

import { REQUEST_STATUSES, REQUEST_TYPES, type AdminUpgradeRequestView, type PaymentView } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiRequestError, billingApi, type AdminRequestQuery } from '../../lib/api';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { PAYMENT_TONE, REQUEST_TONE, formatDate, formatMoney } from '../subscription/format';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

const KNOWN_ERRORS = {
  request_not_open: 1,
  invalid_transition: 1,
  price_required: 1,
  request_not_approved: 1,
  payment_required: 1,
  payment_not_pending: 1,
  validation_failed: 1,
  request_not_found: 1,
  separate_verifier: 1,
};
const input = 'rounded-lg border border-line bg-surface px-3 py-2';
const btn = 'rounded-lg border border-line bg-surface px-3 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60';
const primary = 'rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60';

function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function PaymentRow({ payment, note, onChange }: { payment: PaymentView; note: string; onChange: (p: Promise<unknown>) => void }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2">
      <span className="font-medium">{formatMoney(payment.amount, payment.currency, locale)}</span>
      <span className="text-muted">{t(`Subscription.billing.methods.${payment.method}`)}</span>
      {payment.reference && <span className="text-muted">#{payment.reference}</span>}
      <Badge tone={PAYMENT_TONE[payment.status]}>{t(`Subscription.payment.${payment.status}`)}</Badge>
      {payment.status === 'awaiting_verification' && (
        <span className="ml-auto flex gap-2">
          <ConfirmDialog
            trigger={t('Admin.subs.markPaid')}
            triggerClassName={primary}
            title={t('Admin.subs.verifyTitle')}
            body={t('Admin.subs.verifyBody')}
            confirmLabel={t('Admin.subs.markPaid')}
            cancelLabel={t('Common.cancel')}
            onConfirm={() => onChange(billingApi.verifyPayment(payment.id, { outcome: 'paid', ...(note ? { note } : {}) }))}
          />
          <button type="button" className={btn} onClick={() => onChange(billingApi.verifyPayment(payment.id, { outcome: 'failed', ...(note ? { note } : {}) }))}>
            {t('Admin.subs.markFailed')}
          </button>
        </span>
      )}
    </li>
  );
}

function RequestPanel({ request, onChanged }: { request: AdminUpgradeRequestView; onChanged: () => void }) {
  const t = useTranslations() as Translate;
  const plan = request.planCode;
  const [note, setNote] = useState('');
  const [internal, setInternal] = useState(request.internalNote ?? '');
  const [price, setPrice] = useState(request.agreedPrice === null ? '' : String(request.agreedPrice));
  const [currency, setCurrency] = useState(request.currency ?? 'USD');
  const [period, setPeriod] = useState<'monthly' | 'yearly'>(request.billingPeriod ?? 'monthly');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [endsAt, setEndsAt] = useState(inDays(period === 'yearly' ? 365 : 30));
  const [waive, setWaive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: (p: Promise<unknown>) => p,
    onSuccess: () => {
      setError(null);
      onChanged();
    },
    onError: (e) => setError(e instanceof ApiRequestError && e.code in KNOWN_ERRORS ? t(`Admin.subs.errors.${e.code}`) : t('Admin.failed')),
  });
  const go = (p: Promise<unknown>) => run.mutate(p);
  const open = ['pending', 'under_review', 'awaiting_payment'].includes(request.status);
  const approved = request.status === 'approved';
  const terms = {
    ...(price.trim() ? { agreedPrice: Number(price) } : {}),
    currency,
    ...(plan === 'business' ? { billingPeriod: period } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  };

  return (
    <div className="mt-3 grid gap-3 border-t border-line pt-3">
      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        {request.organization && <div><dt className="text-xs uppercase text-muted">{t('Subscription.form.organization')}</dt><dd>{request.organization}</dd></div>}
        {request.expectedUsage !== null && <div><dt className="text-xs uppercase text-muted">{t('Admin.subs.expectedUsage')}</dt><dd>{request.expectedUsage}</dd></div>}
        {request.userCount !== null && <div><dt className="text-xs uppercase text-muted">{t('Subscription.form.users')}</dt><dd>{request.userCount}</dd></div>}
        <div><dt className="text-xs uppercase text-muted">{t('Admin.subs.assigned')}</dt><dd>{request.assignedTo?.fullName ?? t('Admin.subs.unassigned')}</dd></div>
        {request.billingPeriod && <div><dt className="text-xs uppercase text-muted">{t('Subscription.fact.billing')}</dt><dd>{t(`Subscription.period.${request.billingPeriod}`)}</dd></div>}
      </dl>
      {request.message && <p className="rounded-lg bg-canvas p-2"><span className="font-semibold">{t('Subscription.form.reason')}: </span>{request.message}</p>}
      {request.requirements && <p className="rounded-lg bg-canvas p-2"><span className="font-semibold">{t('Subscription.form.requirements')}: </span>{request.requirements}</p>}

      {(open || approved) && (
        <div className="grid gap-2">
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('Admin.subs.messageToUser')}</span>
            <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={input} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('Admin.subs.internalNote')}</span>
            <input value={internal} maxLength={1000} onChange={(e) => setInternal(e.target.value)} className={input} />
          </label>
        </div>
      )}

      {open && (
        <div className="flex flex-wrap gap-2">
          {request.status === 'pending' && (
            <button type="button" className={btn} disabled={run.isPending} onClick={() => go(billingApi.adminReview(request.id, { status: 'under_review', assignToMe: true, internalNote: internal, ...(note.trim() ? { note: note.trim() } : {}) }))}>
              {t('Admin.subs.startReview')}
            </button>
          )}
          {request.status !== 'awaiting_payment' && (
            <button type="button" className={btn} disabled={run.isPending} onClick={() => go(billingApi.adminReview(request.id, { status: 'awaiting_payment', assignToMe: true, internalNote: internal, ...(note.trim() ? { note: note.trim() } : {}) }))}>
              {t('Admin.subs.awaitPayment')}
            </button>
          )}
        </div>
      )}

      {open && plan !== 'free' && (
        <fieldset className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-4">
          <legend className="px-1 text-sm font-semibold">{t('Admin.subs.terms')}</legend>
          {plan === 'business' && (
            <select aria-label={t('Subscription.fact.billing')} value={period} onChange={(e) => setPeriod(e.target.value as 'monthly' | 'yearly')} className={input}>
              <option value="monthly">{t('Subscription.period.monthly')}</option>
              <option value="yearly">{t('Subscription.period.yearly')}</option>
            </select>
          )}
          <input aria-label={t('Subscription.fact.agreed')} placeholder={t('Admin.subs.pricePlaceholder')} type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
          <select aria-label={t('Admin.subs.currency')} value={currency} onChange={(e) => setCurrency(e.target.value)} className={input}>
            <option value="USD">USD</option>
            <option value="KHR">KHR</option>
          </select>
        </fieldset>
      )}

      {(open || approved) && (
        <div className="flex flex-wrap gap-2">
          {open && (
            <ConfirmDialog
              trigger={t('Admin.subs.approve')}
              triggerClassName={primary}
              title={t('Admin.subs.approveTitle')}
              body={t('Admin.subs.approveBody')}
              confirmLabel={t('Admin.subs.approve')}
              cancelLabel={t('Common.cancel')}
              onConfirm={() => go(billingApi.approve(request.id, terms))}
            />
          )}
          <ConfirmDialog
            trigger={t('Admin.reject')}
            triggerClassName="rounded-lg border border-danger/40 px-3 py-2 font-semibold text-danger hover:bg-danger-soft"
            title={t('Admin.subs.rejectTitle')}
            body={note.trim() ? t('Admin.subs.rejectBody') : t('Admin.rejectNeedsNote')}
            confirmLabel={t('Admin.reject')}
            cancelLabel={t('Common.cancel')}
            busy={!note.trim()}
            onConfirm={() => go(billingApi.reject(request.id, note.trim()))}
          />
        </div>
      )}

      {(open || approved) && plan !== 'free' && (
        <div className="grid gap-2 rounded-lg border border-line p-3">
          <p className="text-sm font-semibold">{t('Admin.subs.payments')}</p>
          {request.payments.length === 0 && <p className="text-sm text-muted">{t('Subscription.billing.none')}</p>}
          <ul className="grid gap-1">
            {request.payments.map((p) => (
              <PaymentRow key={p.id} payment={p} note={note.trim()} onChange={go} />
            ))}
          </ul>
          <div className="grid gap-2 sm:grid-cols-5">
            <input aria-label={t('Subscription.billing.amount')} placeholder={t('Subscription.billing.amount')} type="number" min={0} step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={input} />
            <select aria-label={t('Subscription.billing.method')} value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={input}>
              {['bank_transfer', 'cash', 'mobile_wallet', 'other'].map((m) => (
                <option key={m} value={m}>{t(`Subscription.billing.methods.${m}`)}</option>
              ))}
            </select>
            <input aria-label={t('Subscription.billing.reference')} placeholder={t('Subscription.billing.reference')} maxLength={100} value={payRef} onChange={(e) => setPayRef(e.target.value)} className={input} />
            <button
              type="button"
              className={btn}
              disabled={run.isPending || !(Number(payAmount) > 0)}
              onClick={() => go(billingApi.recordPayment({ requestId: request.id, amount: Number(payAmount), currency, method: payMethod, ...(payRef.trim() ? { reference: payRef.trim() } : {}) }))}
            >
              {t('Admin.subs.recordPayment')}
            </button>
          </div>
        </div>
      )}

      {approved && (
        <div className="grid gap-2 rounded-lg border border-brand/40 bg-brand-soft/40 p-3">
          <p className="text-sm font-semibold">{t('Admin.subs.activateTitle')}</p>
          <div className="grid gap-2 sm:grid-cols-3 sm:items-end">
            {plan !== 'free' && (
              <label className="grid gap-1">
                <span className="text-xs font-medium text-ink-soft">{t('Admin.expires')}</span>
                <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={input} />
              </label>
            )}
            {plan !== 'free' && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} />
                <span className="text-sm">{t('Admin.subs.waive')}</span>
              </label>
            )}
            <ConfirmDialog
              trigger={t('Admin.subs.activate')}
              triggerClassName={primary}
              title={t('Admin.subs.activateConfirmTitle')}
              body={t('Admin.subs.activateConfirmBody', { user: request.user.email })}
              confirmLabel={t('Admin.subs.activate')}
              cancelLabel={t('Common.cancel')}
              onConfirm={() => go(billingApi.activate(request.id, { ...(plan !== 'free' ? { expiresAt: new Date(`${endsAt}T00:00:00+07:00`).toISOString() } : {}), ...(waive ? { waivePayment: true } : {}), ...(note.trim() ? { note: note.trim() } : {}) }))}
            />
          </div>
          {waive && <p className="text-xs text-muted">{t('Admin.subs.waiveHint')}</p>}
        </div>
      )}
      {request.decisionNote && !open && <p className="text-sm text-muted">{t('Subscription.requests.feedback')}: {request.decisionNote}</p>}
      {error && <ErrorBox message={error} />}
    </div>
  );
}

export default function UpgradesTab() {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const client = useQueryClient();
  const [filters, setFilters] = useState<AdminRequestQuery>({ status: 'pending', sort: 'oldest', page: 1, pageSize: 10 });
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['admin', 'requests', filters], queryFn: () => billingApi.adminRequests(filters) });
  const set = (patch: Partial<AdminRequestQuery>) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const changed = () => {
    void client.invalidateQueries({ queryKey: ['admin'] });
  };
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.pageSize)) : 1;

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{t('Admin.subs.requestsTitle')}</h2>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: search.trim() || undefined });
        }}
      >
        <input aria-label={t('Admin.subs.search')} placeholder={t('Admin.subs.search')} value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
        <select aria-label={t('Admin.subs.status')} value={filters.status} onChange={(e) => set({ status: e.target.value })} className={input}>
          <option value="all">{t('Admin.subs.allStatuses')}</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>{t(`Subscription.requestStatus.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t('Subscription.form.type')} value={filters.type ?? ''} onChange={(e) => set({ type: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.allTypes')}</option>
          {REQUEST_TYPES.map((s) => (
            <option key={s} value={s}>{t(`Subscription.requestType.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t('Subscription.form.plan')} value={filters.plan ?? ''} onChange={(e) => set({ plan: e.target.value || undefined })} className={input}>
          <option value="">{t('Admin.subs.allPlans')}</option>
          {['free', 'business', 'enterprise'].map((s) => (
            <option key={s} value={s}>{t(`Subscription.planNames.${s}`)}</option>
          ))}
        </select>
        <select aria-label={t('Admin.subs.assigned')} value={filters.assigned ?? ''} onChange={(e) => set({ assigned: (e.target.value || undefined) as 'me' | 'none' | undefined })} className={input}>
          <option value="">{t('Admin.subs.anyone')}</option>
          <option value="me">{t('Admin.subs.mine')}</option>
          <option value="none">{t('Admin.subs.unassigned')}</option>
        </select>
        <select aria-label={t('Admin.subs.sort')} value={filters.sort} onChange={(e) => set({ sort: e.target.value as 'newest' | 'oldest' })} className={input}>
          <option value="oldest">{t('Admin.subs.oldest')}</option>
          <option value="newest">{t('Admin.subs.newest')}</option>
        </select>
        <button type="submit" className={btn}>{t('Admin.subs.apply')}</button>
      </form>

      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {query.isPending && <Spinner label={t('Common.loading')} />}
      {query.data?.items.length === 0 && <EmptyState title={t('Admin.empty')} />}
      <ul className="grid gap-2">
        {query.data?.items.map((r) => {
          const open = openId === r.id;
          return (
            <li key={r.id} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {r.user.fullName} <span className="font-normal text-muted">· {r.user.email}</span>
                    {r.organization && <span className="font-normal text-muted"> · {r.organization}</span>}
                  </p>
                  <p className="text-sm text-muted">
                    #{r.id.slice(0, 8)} · {t(`Subscription.requestType.${r.type}`)} · {t(`Subscription.planNames.${r.currentPlanCode}`)} → {r.planName}
                    {r.billingPeriod && ` (${t(`Subscription.period.${r.billingPeriod}`)})`} · {formatDate(r.createdAt, locale)}
                    {r.assignedTo && ` · ${r.assignedTo.fullName}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={REQUEST_TONE[r.status]}>{t(`Subscription.requestStatus.${r.status}`)}</Badge>
                  <button type="button" aria-expanded={open} className={btn} onClick={() => setOpenId(open ? null : r.id)}>
                    {open ? t('Subscription.requests.hide') : t('Subscription.requests.details')}
                  </button>
                </div>
              </div>
              {open && <RequestPanel request={r} onChanged={changed} />}
            </li>
          );
        })}
      </ul>
      {query.data && query.data.total > query.data.pageSize && (
        <div className="flex items-center gap-2">
          <button type="button" className={btn} disabled={(filters.page ?? 1) <= 1} onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) - 1 }))}>
            {t('Admin.subs.prev')}
          </button>
          <span className="text-sm text-muted">{t('Admin.subs.pageOf', { page: filters.page ?? 1, pages })}</span>
          <button type="button" className={btn} disabled={(filters.page ?? 1) >= pages} onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) + 1 }))}>
            {t('Admin.subs.next')}
          </button>
        </div>
      )}
    </div>
  );
}
