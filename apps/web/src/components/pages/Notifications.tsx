'use client';

import type { NotificationView } from '@where2open/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '../../i18n/navigation';
import { useMarkRead, useNotifications } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import Icon from '../shell/Icon';
import { EmptyState, ErrorBox, Spinner } from '../ui';

type Tab = 'all' | 'unread' | 'analyses' | 'billing';

const isBilling = (type: string) => type.startsWith('sub_') || type.startsWith('quota_');

function Item({ n }: { n: NotificationView }) {
  const t = useTranslations('Notifications');
  const locale = useLocale();
  const mark = useMarkRead();
  const display = useDisplay();
  const name = typeof n.data.name === 'string' ? n.data.name : '';
  const body = t(`types.${n.type}`, {
    name,
    score: typeof n.data.bestScore === 'number' ? Math.round(n.data.bestScore) : 0,
    used: Number(n.data.used ?? 0),
    quota: Number(n.data.quota ?? 0),
    plan: typeof n.data.plan === 'string' ? n.data.plan : '',
    date: typeof n.data.date === 'string' ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Phnom_Penh' }).format(new Date(n.data.date)) : '',
  });
  const billing = isBilling(n.type);
  const target = n.type === 'sub_activated' || n.type === 'sub_suspended' || n.type === 'sub_expired' || n.type === 'sub_renewal_approaching' || n.type === 'sub_expiring_soon' || n.type === 'sub_grace' || n.type.startsWith('quota_') ? '#current' : '#requests';
  const openLabel = n.runId ? t(n.read ? 'viewResults' : 'openAnalysis') : t(target === '#current' ? 'viewPlan' : 'viewRequest');
  const openHref = n.runId ? `/analyses/${n.runId}` : `/subscription${target}`;
  return (
    <li
      className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 ${n.read ? 'border-line bg-surface' : 'border-brand/40 border-l-4 border-l-brand bg-brand-soft'}`}
    >
      <span
        aria-hidden
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${n.read ? 'bg-canvas text-muted' : 'bg-surface text-brand'}`}
      >
        <Icon name={billing ? 'card' : 'doc'} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`flex flex-wrap items-center gap-2 ${n.read ? 'font-medium text-ink-soft' : 'font-semibold'}`}>
          <span>{body}</span>
          {!n.read && (
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-brand-dark">{t('unreadBadge')}</span>
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted">{display.dateTime(n.createdAt)}</p>
      </div>
      <div className="flex items-center gap-2">
        {(n.runId || billing) && (
          <Link
            href={openHref}
            className={`rounded-lg px-4 py-2 font-semibold ${n.read ? 'border border-line bg-surface hover:bg-canvas' : 'bg-brand text-white hover:opacity-90'}`}
          >
            {openLabel}
          </Link>
        )}
        {!n.read && (
          <button
            type="button"
            disabled={mark.isPending}
            onClick={() => mark.mutate([n.id])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 font-semibold hover:bg-canvas disabled:opacity-60"
          >
            <Icon name="check" size={16} />
            {t('markRead')}
          </button>
        )}
      </div>
    </li>
  );
}

export default function Notifications() {
  const t = useTranslations('Notifications');
  const list = useNotifications();
  const markAll = useMarkRead();
  const [tab, setTab] = useState<Tab>('all');
  const items = list.data?.items ?? [];
  const unread = list.data?.unread ?? 0;
  const visible = items.filter((n) =>
    tab === 'unread' ? !n.read : tab === 'analyses' ? n.type.startsWith('run_') : tab === 'billing' ? isBilling(n.type) : true,
  );
  const tabs: { id: Tab; label: string }[] = [
    { id: 'all', label: `${t('tabAll')} (${items.length})` },
    { id: 'unread', label: `${t('tabUnread')} (${unread})` },
    { id: 'analyses', label: t('tabAnalyses') },
    { id: 'billing', label: t('tabBilling') },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <p className="mt-1 text-ink-soft">{t('subtitle')}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div role="tablist" aria-label={t('title')} className="flex flex-wrap gap-1">
          {tabs.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={tab === x.id}
              onClick={() => setTab(x.id)}
              className={`-mb-px border-b-2 px-3 py-2 font-medium ${tab === x.id ? 'border-brand text-brand-dark' : 'border-transparent text-ink-soft hover:text-ink'}`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={markAll.isPending || unread === 0}
          onClick={() => markAll.mutate(undefined)}
          className="mb-2 rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-brand-dark hover:bg-brand-soft disabled:cursor-not-allowed disabled:text-muted disabled:opacity-60 disabled:hover:bg-surface"
        >
          {t('markAll')}
        </button>
      </div>
      {list.isPending && <Spinner label={t('loading')} />}
      {list.isError && <ErrorBox message={t('failed')} onRetry={() => void list.refetch()} />}
      {list.data && items.length === 0 && <EmptyState title={t('empty')}>{t('emptyBody')}</EmptyState>}
      {items.length > 0 && visible.length === 0 && <EmptyState title={t('emptyFilter')}>{t('emptyFilterBody')}</EmptyState>}
      <ul className="grid gap-3">
        {visible.map((n) => (
          <Item key={n.id} n={n} />
        ))}
      </ul>
      <p className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-ink-soft">
        <Icon name="bell" size={16} />
        {t('emailNote')}
      </p>
    </div>
  );
}
