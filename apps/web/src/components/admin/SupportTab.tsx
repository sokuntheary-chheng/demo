'use client';

import {
  SUPPORT_KINDS,
  SUPPORT_STATUSES,
  type AdminSupportMessageView,
  type SupportKind,
  type SupportStatus,
} from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

function MessageCard({ message }: { message: AdminSupportMessageView }) {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [status, setStatus] = useState<SupportStatus>(message.status);
  const [note, setNote] = useState(message.adminNote ?? '');
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = useMutation({
    mutationFn: () => adminApi.updateSupport(message.id, { status, adminNote: note.trim() || undefined }),
    onSuccess: () => {
      setSaved(true);
      setFailed(false);
      void client.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: () => {
      setSaved(false);
      setFailed(true);
    },
  });
  const context = Object.entries(message.context);

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand">{t(`Support.kinds.${message.kind}`)}</Badge>
        <Badge tone={message.status === 'resolved' ? 'teal' : 'neutral'}>{t(`Support.statuses.${message.status}`)}</Badge>
        <span className="text-xs text-muted">
          {t('Admin.support.from', {
            name: `${message.user.fullName} (${message.user.email})`,
            date: new Date(message.createdAt).toLocaleString(),
          })}
        </span>
      </div>
      <p className="mt-1 font-semibold">{message.subject}</p>
      <p className="whitespace-pre-wrap text-muted">{message.message}</p>
      {message.rating !== null && <p>{t('Admin.support.rating', { rating: message.rating })}</p>}
      {context.length > 0 && (
        <p className="mt-1 text-xs text-muted">
          {t('Admin.support.context')}: {context.map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}
        </p>
      )}
      <div className="mt-3 grid gap-2 md:grid-cols-[auto_1fr_auto] md:items-end">
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.support.status')}</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SupportStatus)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            {SUPPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`Support.statuses.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.support.note')}</span>
          <input
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('Admin.support.save')}
        </button>
      </div>
      {saved && (
        <p role="status" className="mt-1 text-teal">
          {t('Admin.support.saved')}
        </p>
      )}
      {failed && (
        <div className="mt-2">
          <ErrorBox message={t('Admin.failed')} />
        </div>
      )}
    </li>
  );
}

export default function SupportTab() {
  const t = useTranslations() as Translate;
  const [status, setStatus] = useState<SupportStatus | ''>('open');
  const [kind, setKind] = useState<SupportKind | ''>('');
  const query = useQuery({
    queryKey: ['admin', 'support', status, kind],
    queryFn: () => adminApi.support(status || undefined, kind || undefined),
  });

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.support.status')}</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SupportStatus | '')}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            <option value="">{t('Admin.support.anyStatus')}</option>
            {SUPPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`Support.statuses.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.support.kind')}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as SupportKind | '')}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            <option value="">{t('Admin.support.anyKind')}</option>
            {SUPPORT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`Support.kinds.${k}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isPending && <Spinner label={t('Admin.loading')} />}
      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title={t('Admin.support.empty')} />}
      <ul className="grid gap-3">
        {query.data?.map((m) => (
          <MessageCard key={m.id} message={m} />
        ))}
      </ul>
    </div>
  );
}
