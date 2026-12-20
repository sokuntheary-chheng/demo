'use client';

import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { Badge } from '../ui';

const METHODS = ['khqr', 'card', 'transfer'] as const;

export default function PaymentPreview() {
  const t = useTranslations() as Translate;
  return (
    <section id="payment-preview" aria-labelledby="sub-payment-preview" className="scroll-mt-24 rounded-xl border border-dashed border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="sub-payment-preview" className="text-lg font-bold">
          {t('Subscription.paymentPreview.title')}
        </h2>
        <Badge tone="neutral">{t('Subscription.paymentPreview.badge')}</Badge>
      </div>
      <p role="note" className="mt-2 rounded-lg bg-canvas p-3 text-muted">
        {t('Subscription.paymentPreview.note')}
      </p>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('Subscription.paymentPreview.summary')}</h3>
          <dl className="mt-2 grid gap-2">
            {(['plan', 'period', 'amount'] as const).map((key) => (
              <div key={key} className="flex justify-between gap-3 border-b border-line pb-2">
                <dt className="text-muted">{t(`Subscription.paymentPreview.${key}`)}</dt>
                <dd>{t(`Subscription.paymentPreview.${key}Value`)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <fieldset disabled className="min-w-0">
          <legend className="font-semibold">{t('Subscription.paymentPreview.method')}</legend>
          <div className="mt-2 grid gap-2">
            {METHODS.map((method) => (
              <label key={method} className="flex items-center gap-2 rounded-lg border border-line p-3">
                <input type="radio" name="payment-preview-method" defaultChecked={method === 'khqr'} />
                <span>{t(`Subscription.paymentPreview.methods.${method}`)}</span>
              </label>
            ))}
          </div>
          <button type="button" disabled className="mt-3 w-full cursor-not-allowed rounded-lg border border-line bg-canvas px-4 py-2 font-semibold text-muted">
            {t('Subscription.paymentPreview.pay')}
          </button>
        </fieldset>
      </div>
      <p className="mt-3 text-sm text-muted">{t('Subscription.paymentPreview.footnote')}</p>
    </section>
  );
}
