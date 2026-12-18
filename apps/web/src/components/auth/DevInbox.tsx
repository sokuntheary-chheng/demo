'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { authApi, type DevMailItem } from '../../lib/api';
import { Badge, EmptyState } from '../ui';
import AuthCard from './AuthCard';
import Field from './Field';

export default function DevInbox({ initialEmail }: { initialEmail?: string }) {
  const t = useTranslations('Auth.devInbox');
  const [email, setEmail] = useState(initialEmail ?? '');
  const [items, setItems] = useState<DevMailItem[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'disabled'>('idle');

  const load = useCallback(async (address: string) => {
    if (!address) return;
    setState('loading');
    try {
      setItems(await authApi.devInbox(address));
      setState('idle');
    } catch {
      setItems(null);
      setState('disabled');
    }
  }, []);

  useEffect(() => {
    if (initialEmail) void load(initialEmail);
  }, [initialEmail, load]);

  return (
    <AuthCard title={t('title')} subtitle={t('intro')}>
      <Badge tone="amber">{t('badge')}</Badge>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(email.trim().toLowerCase());
        }}
        className="grid gap-3"
      >
        <Field label={t('email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button
          type="submit"
          className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('load')}
        </button>
      </form>
      {state === 'disabled' && <p role="alert">{t('disabled')}</p>}
      {items?.length === 0 && <EmptyState title={t('empty')} />}
      {items?.map((m) => (
        <article key={m.id} className="rounded-lg border border-line p-3">
          <h2 className="font-semibold">{m.subject}</h2>
          <p className="text-muted">{m.body}</p>
          {m.link && (
            <a href={m.link} className="mt-2 inline-block break-all font-semibold text-brand">
              {t('openLink')}
            </a>
          )}
        </article>
      ))}
    </AuthCard>
  );
}
