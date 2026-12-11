'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createUpgradeRequestSchema, type SubscriptionView, type UpgradeRequestView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { ApiRequestError, billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, ErrorBox, Spinner } from '../ui';
import { SubmitButton } from '../auth/Field';
import UsageMeter from './UsageMeter';

type RequestValues = z.infer<typeof createUpgradeRequestSchema>;

const STATUS_TONE = { pending: 'amber', approved: 'teal', rejected: 'danger', cancelled: 'neutral' } as const;

function RequestForm({ view, onDone }: { view: SubscriptionView; onDone: () => void }) {
  const t = useTranslations() as Translate;
  const [error, setError] = useState<string | null>(null);
  const options = (['business', 'enterprise'] as const).filter((code) => code !== view.plan.code);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RequestValues>({
    resolver: zodResolver(createUpgradeRequestSchema),
    defaultValues: { planCode: options[0] },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await billingApi.requestUpgrade(values);
      onDone();
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.code === 'request_pending'
          ? t('Subscription.errors.pending')
          : t('Auth.errors.generic'),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-3 grid max-w-lg gap-3">
      <div className="grid gap-1">
        <label htmlFor="up-plan" className="font-medium text-ink-soft">
          {t('Subscription.request.plan')}
        </label>
        <select id="up-plan" className="rounded-lg border border-line bg-white px-3 py-2" {...register('planCode')}>
          {options.map((code) => (
            <option key={code} value={code}>
              {t(`Subscription.planNames.${code}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <label htmlFor="up-message" className="font-medium text-ink-soft">
          {t('Subscription.request.message')}
        </label>
        <textarea
          id="up-message"
          rows={3}
          maxLength={500}
          className="rounded-lg border border-line bg-white px-3 py-2"
          {...register('message')}
        />
        {errors.message && (
          <p role="alert" className="text-xs text-danger">
            {t('Form.tooLong', { max: 500 })}
          </p>
        )}
      </div>
      {error && <ErrorBox message={error} />}
      <SubmitButton busy={isSubmitting}>{t('Subscription.request.submit')}</SubmitButton>
    </form>
  );
}

export default function Subscription() {
  const t = useTranslations() as Translate;
  const [view, setView] = useState<SubscriptionView | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    billingApi
      .subscription()
      .then(setView)
      .catch(() => setFailed(true));
  }, []);

  useEffect(load, [load]);

  if (failed)
    return (
      <div className="p-6">
        <ErrorBox message={t('Subscription.errors.load')} onRetry={load} />
      </div>
    );
  if (!view)
    return (
      <div className="p-6">
        <Spinner label={t('Common.loading')} />
      </div>
    );

  const pending = view.pendingRequest;
  const canRequest = view.plan.code !== 'enterprise' && !pending;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <h1 className="text-2xl font-bold">{t('Subscription.title')}</h1>

      <section aria-labelledby="sub-plan" className="rounded-xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="sub-plan" className="text-lg font-semibold">
            {t('Subscription.current', { plan: t(`Subscription.planNames.${view.plan.code}`) })}
          </h2>
          {view.status === 'expired' && <Badge tone="amber">{t('Subscription.lapsed')}</Badge>}
          {view.expiresAt && view.status === 'active' && (
            <Badge tone="teal">
              {t('Subscription.until', { date: new Date(view.expiresAt).toLocaleDateString() })}
            </Badge>
          )}
        </div>
        <ul className="mt-2 grid gap-1">
          {view.plan.features.map((f) => (
            <li key={f} className="flex gap-2">
              <span aria-hidden className="text-teal">
                ✓
              </span>
              {t(`Subscription.features.${f}`)}
            </li>
          ))}
        </ul>
        <div className="mt-4 max-w-md">
          <UsageMeter usage={view.usage} />
        </div>
      </section>

      <section aria-labelledby="sub-up" className="rounded-xl border border-line bg-white p-4">
        <h2 id="sub-up" className="text-lg font-semibold">
          {t('Subscription.request.title')}
        </h2>
        <p className="text-muted">{t('Subscription.request.intro')}</p>
        {pending && (
          <div className="mt-3 rounded-lg border border-line bg-canvas p-3">
            <p className="font-medium">
              {t('Subscription.request.waiting', { plan: t(`Subscription.planNames.${pending.planCode}`) })}
            </p>
            <button
              type="button"
              className="mt-2 rounded-md border border-line bg-white px-3 py-1 font-semibold hover:bg-brand-soft"
              onClick={async () => {
                await billingApi.cancelRequest(pending.id).catch(() => undefined);
                load();
              }}
            >
              {t('Subscription.request.cancel')}
            </button>
          </div>
        )}
        {canRequest && <RequestForm view={view} onDone={load} />}
        {view.plan.code === 'enterprise' && <p className="mt-3 text-muted">{t('Subscription.request.top')}</p>}
        <p className="mt-3 rounded-lg border border-dashed border-line p-3 text-muted">{t('Subscription.noPayment')}</p>
      </section>

      {view.requests.length > 0 && (
        <section aria-labelledby="sub-hist" className="rounded-xl border border-line bg-white p-4">
          <h2 id="sub-hist" className="text-lg font-semibold">
            {t('Subscription.history')}
          </h2>
          <ul className="mt-2 grid gap-2">
            {view.requests.map((r: UpgradeRequestView) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3"
              >
                <span>
                  {t(`Subscription.planNames.${r.planCode}`)} · {new Date(r.createdAt).toLocaleDateString()}
                  {r.decisionNote && <span className="block text-xs text-muted">{r.decisionNote}</span>}
                </span>
                <Badge tone={STATUS_TONE[r.status]}>{t(`Subscription.status.${r.status}`)}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
