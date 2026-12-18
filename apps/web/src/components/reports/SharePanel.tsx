'use client';

import type { CreatedShare } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { ApiRequestError, billingApi } from '../../lib/api';
import { useCreateShare, useRevokeShare, useShares } from '../../lib/queries';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox, Section } from '../ui';

/** Read-only links for a report. A paid plan makes them; the person who opens one must be signed in. */
export default function SharePanel({ reportId }: { reportId: string }) {
  const t = useTranslations('Report.share');
  const shares = useShares(reportId);
  const create = useCreateShare(reportId);
  const revoke = useRevokeShare(reportId);
  const [paid, setPaid] = useState<boolean | null>(null);
  const [fresh, setFresh] = useState<{ share: CreatedShare; url: string } | null>(null);
  const [error, setError] = useState<'plan' | 'limit' | 'failed' | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    billingApi
      .subscription()
      .then((s) => setPaid(s.plan.code !== 'free'))
      .catch(() => setPaid(null));
  }, []);

  async function make() {
    setError(null);
    setCopied(false);
    try {
      const share = await create.mutateAsync();
      setFresh({ share, url: `${window.location.origin}${share.path}` });
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : '';
      setError(code === 'plan_required' ? 'plan' : code === 'share_limit' ? 'limit' : 'failed');
    }
  }

  const active = shares.data?.filter((s) => !s.revokedAt) ?? [];

  return (
    <Section title={t('title')} aside={<Badge tone="amber">{t('paid')}</Badge>}>
      <p className="text-ink-soft">{t('intro')}</p>

      {(paid === false || error === 'plan') && (
        <div role="note" className="mt-3 rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('planTitle')}</p>
          <p>{t('planBody')}</p>
          <Link href="/subscription" className="mt-1 inline-block font-semibold text-brand">
            {t('planLink')}
          </Link>
        </div>
      )}

      {paid !== false && (
        <button
          type="button"
          disabled={create.isPending}
          onClick={() => void make()}
          className="mt-3 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('create')}
        </button>
      )}
      {error === 'limit' && (
        <p role="alert" className="mt-2 text-danger">
          {t('limit')}
        </p>
      )}
      {error === 'failed' && (
        <div className="mt-2">
          <ErrorBox message={t('failed')} />
        </div>
      )}

      {fresh && (
        <div className="mt-3 rounded-lg border border-teal/40 bg-teal-soft p-3">
          <p className="font-semibold">{t('created')}</p>
          <label className="mt-1 grid gap-1">
            <span className="text-xs text-muted">{t('linkLabel')}</span>
            <input
              readOnly
              value={fresh.url}
              onFocus={(e) => e.currentTarget.select()}
              className="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs"
            />
          </label>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(fresh.url).catch(() => undefined);
                setCopied(true);
              }}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold hover:bg-brand-soft"
            >
              {t('copy')}
            </button>
            <span role="status" className="text-teal">
              {copied ? t('copied') : ''}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted">{t('once')}</p>
        </div>
      )}

      <h3 className="mt-4 font-semibold">{t('listTitle', { count: active.length })}</h3>
      {shares.data?.length === 0 && <p className="text-muted">{t('none')}</p>}
      <ul className="mt-1 grid gap-2">
        {shares.data?.map((s) => (
          <li
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-2"
          >
            <span className="text-sm">
              {t('row', { date: new Date(s.createdAt).toLocaleDateString(), views: s.viewCount })}
              {s.revokedAt && <span className="ml-2 text-muted">{t('revoked')}</span>}
            </span>
            {!s.revokedAt && (
              <ConfirmDialog
                trigger={t('revoke')}
                title={t('revokeTitle')}
                body={t('revokeBody')}
                confirmLabel={t('revokeConfirm')}
                cancelLabel={t('keep')}
                busy={revoke.isPending}
                onConfirm={() => revoke.mutate(s.id)}
                triggerClassName="rounded-md border border-line px-3 py-1 text-sm font-semibold text-danger hover:bg-danger-soft"
              />
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
