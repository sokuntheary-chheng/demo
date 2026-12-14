'use client';

import type { NotificationView } from '@where2open/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useMarkRead, useNotifications } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import { EmptyState, ErrorBox, Spinner } from '../ui';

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
  const billing = n.type.startsWith('sub_') || n.type.startsWith('quota_');
  const target = n.type === 'sub_activated' || n.type === 'sub_suspended' || n.type === 'sub_expired' || n.type === 'sub_renewal_approaching' || n.type === 'sub_expiring_soon' || n.type === 'sub_grace' || n.type.startsWith('quota_') ? '#current' : '#requests';
  return (
    <li
      className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3 ${n.read ? 'border-line bg-surface' : 'border-brand bg-brand-soft'}`}
    >
      <div className="min-w-0">
        <p className={n.read ? '' : 'font-semibold'}>{body}</p>
        <p className="text-xs text-muted">{display.dateTime(n.createdAt)}</p>
      </div>
      <div className="flex items-center gap-3">
        {n.runId && (
          <Link href={`/analyses/${n.runId}`} className="font-semibold text-brand">
            {t('open')}
          </Link>
        )}
        {billing && (
          <Link href={`/subscription${target}`} className="font-semibold text-brand">
            {t('open')}
          </Link>
        )}
        {!n.read && (
          <button
            type="button"
            disabled={mark.isPending}
            onClick={() => mark.mutate([n.id])}
            className="rounded-md border border-line bg-surface px-3 py-1 font-semibold hover:bg-canvas"
          >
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
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        {list.data && list.data.unread > 0 && (
          <button
            type="button"
            disabled={markAll.isPending}
            onClick={() => markAll.mutate(undefined)}
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('markAll')}
          </button>
        )}
      </div>
      {list.isPending && <Spinner label={t('loading')} />}
      {list.isError && <ErrorBox message={t('failed')} onRetry={() => void list.refetch()} />}
      {list.data?.items.length === 0 && <EmptyState title={t('empty')}>{t('emptyBody')}</EmptyState>}
      <ul className="grid gap-2">
        {list.data?.items.map((n) => (
          <Item key={n.id} n={n} />
        ))}
      </ul>
      <p className="text-xs text-muted">{t('emailNote')}</p>
    </div>
  );
}
