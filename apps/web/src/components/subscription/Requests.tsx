'use client';

import { CANCELLABLE_REQUEST_STATUSES, createUpgradeRequestSchema, type SubscriptionView, type UpgradeRequestView } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiRequestError, billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox, Spinner } from '../ui';
import { formatDate, formatMoney, PAYMENT_TONE, REQUEST_TONE, type RequestDraft } from './format';

const field = 'rounded-lg border border-line bg-surface px-3 py-2';

function RequestForm({ view, draft, onDone }: { view: SubscriptionView; draft: RequestDraft; onDone: () => void }) {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [type, setType] = useState(draft.type);
  const [planCode, setPlanCode] = useState(draft.planCode);
  const [period, setPeriod] = useState<'monthly' | 'yearly'>(draft.billingPeriod ?? 'monthly');
  const [organization, setOrganization] = useState('');
  const [usage, setUsage] = useState('');
  const [users, setUsers] = useState('');
  const [message, setMessage] = useState('');
  const [requirements, setRequirements] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setType(draft.type);
    setPlanCode(draft.planCode);
    setPeriod(draft.billingPeriod ?? 'monthly');
    setSent(false);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [draft]);

  const send = useMutation({
    mutationFn: billingApi.requestUpgrade,
    onSuccess: () => {
      setSent(true);
      setProblem(null);
      setMessage('');
      setRequirements('');
      void client.invalidateQueries({ queryKey: ['subscription'] });
      onDone();
    },
    onError: (e) => {
      setSent(false);
      const code = e instanceof ApiRequestError ? e.code : '';
      setProblem(t(`Subscription.errors.${['request_pending', 'already_on_plan', 'not_a_downgrade', 'nothing_to_renew'].includes(code) ? code : 'generic'}`));
    },
  });

  const types = ['upgrade', 'downgrade', 'renewal', 'enterprise_quote'] as const;
  const plans = type === 'enterprise_quote' ? (['enterprise'] as const) : (['free', 'business', 'enterprise'] as const);
  const needsPeriod = planCode === 'business' && (type === 'upgrade' || type === 'renewal');
  const enterprise = planCode === 'enterprise';

  function submit(event: FormEvent) {
    event.preventDefault();
    if (send.isPending) return;
    const parsed = createUpgradeRequestSchema.safeParse({
      type,
      planCode,
      ...(needsPeriod ? { billingPeriod: period } : {}),
      ...(organization.trim() ? { organization } : {}),
      ...(usage.trim() ? { expectedUsage: Number(usage) } : {}),
      ...(users.trim() ? { userCount: Number(users) } : {}),
      ...(message.trim() ? { message } : {}),
      ...(requirements.trim() ? { requirements } : {}),
    });
    if (!parsed.success) {
      const path = parsed.error.issues[0]?.path[0];
      setProblem(path === 'requirements' ? t('Subscription.errors.needRequirements') : path === 'planCode' ? t('Subscription.errors.badPlan') : t('Subscription.errors.invalid'));
      return;
    }
    setProblem(null);
    send.mutate(parsed.data);
  }

  return (
    <form ref={ref} onSubmit={submit} noValidate className="mt-4 grid gap-3 rounded-lg border border-line bg-canvas p-4">
      <h3 className="font-semibold">{t('Subscription.form.title')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Subscription.form.type')}</span>
          <select
            value={type}
            onChange={(e) => {
              const next = e.target.value as typeof type;
              setType(next);
              if (next === 'enterprise_quote') setPlanCode('enterprise');
            }}
            className={field}
          >
            {types.map((v) => (
              <option key={v} value={v}>
                {t(`Subscription.requestType.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Subscription.form.plan')}</span>
          <select value={planCode} onChange={(e) => setPlanCode(e.target.value as typeof planCode)} className={field}>
            {plans.map((code) => (
              <option key={code} value={code}>
                {t(`Subscription.planNames.${code}`)}
              </option>
            ))}
          </select>
        </label>
        {needsPeriod && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Subscription.form.period')}</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value as 'monthly' | 'yearly')} className={field}>
              <option value="monthly">{t('Subscription.period.monthly')}</option>
              <option value="yearly">{t('Subscription.period.yearly')}</option>
            </select>
          </label>
        )}
        {planCode !== 'free' && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Subscription.form.usage')}</span>
            <input type="number" min={0} max={100000} inputMode="numeric" value={usage} onChange={(e) => setUsage(e.target.value)} className={field} />
          </label>
        )}
        {enterprise && (
          <>
            <label className="grid gap-1">
              <span className="font-medium text-ink-soft">{t('Subscription.form.organization')}</span>
              <input maxLength={150} value={organization} onChange={(e) => setOrganization(e.target.value)} className={field} />
            </label>
            <label className="grid gap-1">
              <span className="font-medium text-ink-soft">{t('Subscription.form.users')}</span>
              <input type="number" min={1} max={100000} inputMode="numeric" value={users} onChange={(e) => setUsers(e.target.value)} className={field} />
            </label>
          </>
        )}
      </div>
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">{t('Subscription.form.reason')}</span>
        <textarea rows={2} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
      </label>
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">
          {t('Subscription.form.requirements')}
          {type === 'enterprise_quote' ? '' : ` ${t('Subscription.form.optional')}`}
        </span>
        <textarea rows={3} maxLength={1000} value={requirements} onChange={(e) => setRequirements(e.target.value)} className={field} />
      </label>
      <p className="rounded-lg bg-surface p-3 text-sm text-muted">{t('Subscription.form.explain')}</p>
      {view.pendingRequest && <p className="text-sm text-amber">{t('Subscription.form.alreadyOpen')}</p>}
      {problem && <ErrorBox message={problem} />}
      {sent && (
        <p role="status" className="text-teal">
          {t('Subscription.form.sent')}
        </p>
      )}
      <div>
        <button type="submit" disabled={send.isPending || Boolean(view.pendingRequest)} className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
          {send.isPending ? t('Common.loading') : t('Subscription.form.submit')}
        </button>
      </div>
    </form>
  );
}

function RequestDetail({ request }: { request: UpgradeRequestView }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const detail = useQuery({ queryKey: ['subscription', 'request', request.id], queryFn: () => billingApi.requestDetail(request.id) });
  return (
    <div className="mt-2 border-t border-line pt-2 text-sm">
      {detail.isPending && <Spinner label={t('Common.loading')} />}
      {detail.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => detail.refetch()} />}
      {detail.data && (
        <>
          <dl className="grid gap-2 sm:grid-cols-2">
            {request.billingPeriod && (
              <div>
                <dt className="text-xs uppercase text-muted">{t('Subscription.fact.billing')}</dt>
                <dd>{t(`Subscription.period.${request.billingPeriod}`)}</dd>
              </div>
            )}
            {request.agreedPrice !== null && (
              <div>
                <dt className="text-xs uppercase text-muted">{t('Subscription.fact.agreed')}</dt>
                <dd>{formatMoney(request.agreedPrice, request.currency, locale)}</dd>
              </div>
            )}
            {request.organization && (
              <div>
                <dt className="text-xs uppercase text-muted">{t('Subscription.form.organization')}</dt>
                <dd>{request.organization}</dd>
              </div>
            )}
            {request.decisionNote && (
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase text-muted">{t('Subscription.requests.feedback')}</dt>
                <dd className="rounded-lg bg-canvas p-2">{request.decisionNote}</dd>
              </div>
            )}
          </dl>
          {detail.data.payments.length > 0 && (
            <ul className="mt-2 grid gap-1">
              {detail.data.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2">
                  {formatMoney(p.amount, p.currency, locale)}
                  <Badge tone={PAYMENT_TONE[p.status]}>{t(`Subscription.payment.${p.status}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
          <ol className="mt-3 grid gap-1 border-l-2 border-line pl-3">
            {detail.data.timeline.map((e) => (
              <li key={e.id}>
                <span className="font-medium">{t(`Subscription.timeline.${e.type}`)}</span>{' '}
                <span className="text-xs text-muted">{formatDate(e.createdAt, locale)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

export default function Requests({ view, draft, onClear }: { view: SubscriptionView; draft: RequestDraft | null; onClear: () => void }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const client = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const cancel = useMutation({
    mutationFn: billingApi.cancelRequest,
    onSuccess: () => client.invalidateQueries({ queryKey: ['subscription'] }),
  });

  return (
    <section id="requests" aria-labelledby="sub-requests" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <h2 id="sub-requests" className="text-lg font-bold">
        {t('Subscription.requests.title')}
      </h2>
      <p className="text-muted">{t('Subscription.form.explain')}</p>

      {draft ? (
        <RequestForm
          view={view}
          draft={draft}
          onDone={() => {
            setSent(true);
            onClear();
          }}
        />
      ) : (
        !view.pendingRequest && <p className="mt-3 text-sm text-muted">{t('Subscription.requests.pick')}</p>
      )}

      {sent && !draft && (
        <p role="status" className="mt-3 rounded-lg bg-teal-soft p-3 text-teal">
          {t('Subscription.form.sent')}
        </p>
      )}

      <h3 className="mt-5 font-semibold">{t('Subscription.requests.history')}</h3>
      {view.requests.length === 0 ? (
        <p className="mt-1 rounded-lg bg-canvas p-3 text-muted">{t('Subscription.requests.empty')}</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {view.requests.map((r) => {
            const open = expanded === r.id;
            return (
              <li key={r.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold">
                      {t(`Subscription.requestType.${r.type}`)} · {r.planName}
                    </span>
                    {r.billingPeriod && <span className="text-muted"> · {t(`Subscription.period.${r.billingPeriod}`)}</span>}
                    <span className="block text-xs text-muted">
                      {t('Subscription.requests.sent', { date: formatDate(r.createdAt, locale) })} · #{r.id.slice(0, 8)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={REQUEST_TONE[r.status]}>{t(`Subscription.requestStatus.${r.status}`)}</Badge>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setExpanded(open ? null : r.id)}
                      className="rounded-md border border-line px-2 py-1 text-sm font-semibold hover:bg-brand-soft"
                    >
                      {open ? t('Subscription.requests.hide') : t('Subscription.requests.details')}
                    </button>
                    {CANCELLABLE_REQUEST_STATUSES.includes(r.status) && (
                      <ConfirmDialog
                        trigger={t('Subscription.requests.cancel')}
                        triggerClassName="rounded-md border border-line px-2 py-1 text-sm font-semibold hover:bg-danger-soft"
                        title={t('Subscription.requests.cancelTitle')}
                        body={t('Subscription.requests.cancelBody')}
                        confirmLabel={t('Subscription.requests.cancel')}
                        cancelLabel={t('Common.cancel')}
                        busy={cancel.isPending}
                        onConfirm={() => cancel.mutate(r.id)}
                      />
                    )}
                  </span>
                </div>
                {open && <RequestDetail request={r} />}
              </li>
            );
          })}
        </ul>
      )}
      {cancel.isError && (
        <div className="mt-2">
          <ErrorBox message={t('Subscription.errors.generic')} />
        </div>
      )}
    </section>
  );
}
