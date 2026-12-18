'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { authApi } from '../../lib/api';
import { describeDevice } from '../../lib/display-format';
import type { Translate } from '../../lib/format';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox } from '../ui';
import { SettingsSection, SuccessNote } from './parts';
import { SECURITY_ACTIVITY_KEY } from './SecuritySection';

const SESSIONS_KEY = ['settings', 'sessions'];

export default function SessionsSection() {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const queryClient = useQueryClient();
  const sessions = useQuery({ queryKey: SESSIONS_KEY, queryFn: authApi.sessions });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
      queryClient.invalidateQueries({ queryKey: SECURITY_ACTIVITY_KEY }),
    ]);

  const revoke = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onMutate: () => {
      setError(false);
      setNotice(null);
    },
    onSuccess: async () => {
      setNotice(t('Settings.sessions.revoked'));
      await refresh();
    },
    onError: async () => {
      setError(true);
      await refresh();
    },
  });

  const revokeOthers = useMutation({
    mutationFn: authApi.revokeOtherSessions,
    onMutate: () => {
      setError(false);
      setNotice(null);
    },
    onSuccess: async ({ revoked }) => {
      setNotice(t('Settings.sessions.revokedOthers', { count: revoked }));
      await refresh();
    },
    onError: () => setError(true),
  });

  const items = sessions.data ?? [];
  const others = items.filter((s) => !s.current);
  const busy = revoke.isPending || revokeOthers.isPending;

  return (
    <SettingsSection id="sessions" title={t('Settings.sessions.title')} description={t('Settings.sessions.intro')}>
      {sessions.isError && <ErrorBox message={t('Settings.sessions.failed')} onRetry={() => sessions.refetch()} />}
      {sessions.isPending && <p className="text-muted">{t('Common.loading')}</p>}
      <ul className="grid gap-2" aria-busy={sessions.isFetching}>
        {items.map((s) => {
          const device = describeDevice(s.userAgent);
          const name =
            device.browser || device.os
              ? [device.browser, device.os].filter(Boolean).join(' · ')
              : t('Settings.sessions.unknownDevice');
          return (
            <li
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{name}</span>
                  {s.current && <Badge tone="teal">{t('Settings.sessions.current')}</Badge>}
                </p>
                <p className="text-xs text-muted">
                  {t('Settings.sessions.ip', { ip: s.ip ?? t('Settings.sessions.noIp') })} ·{' '}
                  {t('Settings.sessions.lastSeen', { date: display.dateTime(s.lastSeenAt) })} ·{' '}
                  {t('Settings.sessions.signedIn', { date: display.dateTime(s.createdAt) })}
                </p>
              </div>
              {!s.current && (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-md border border-danger/40 px-3 py-1 font-semibold text-danger hover:bg-danger-soft disabled:opacity-60"
                  onClick={() => revoke.mutate(s.id)}
                >
                  {t('Settings.sessions.revoke')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {sessions.isSuccess && others.length === 0 && (
        <p className="mt-2 text-muted">{t('Settings.sessions.none')}</p>
      )}
      {error && <div className="mt-3"><ErrorBox message={t('Settings.sessions.actionFailed')} /></div>}
      {notice && <div className="mt-3"><SuccessNote>{notice}</SuccessNote></div>}
      <div className="mt-4">
        {others.length > 0 ? (
          <ConfirmDialog
            trigger={t('Settings.sessions.revokeOthers')}
            title={t('Settings.sessions.revokeOthersTitle')}
            body={t('Settings.sessions.revokeOthersBody', { count: others.length })}
            confirmLabel={t('Settings.sessions.revokeOthers')}
            cancelLabel={t('Settings.keep')}
            busy={busy}
            onConfirm={() => revokeOthers.mutate()}
          />
        ) : (
          <button
            type="button"
            disabled
            className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger opacity-60"
          >
            {t('Settings.sessions.revokeOthers')}
          </button>
        )}
      </div>
    </SettingsSection>
  );
}
