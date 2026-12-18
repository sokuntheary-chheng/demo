'use client';

import type { NotificationGroup, NotificationPreferences } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { accountApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { preferencesChanged } from '../../lib/settings';
import { ErrorBox } from '../ui';
import { SettingsSection, SubmitDisabled, SuccessNote } from './parts';

const KEY = ['settings', 'notification-preferences'];

const CATEGORIES: { id: 'analysis' | 'usage' | 'billing'; groups: NotificationGroup[] }[] = [
  { id: 'analysis', groups: ['run_done', 'run_failed'] },
  { id: 'usage', groups: ['quota_70', 'quota_90', 'quota_100'] },
  { id: 'billing', groups: ['sub_requests', 'sub_payments', 'sub_activation', 'sub_renewal', 'sub_expiry'] },
];

export default function NotificationsSection() {
  const t = useTranslations() as Translate;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: accountApi.notificationPreferences });
  const [draft, setDraft] = useState<NotificationPreferences | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (query.data) setDraft(query.data);
  }, [query.data]);

  const save = useMutation({
    mutationFn: (prefs: NotificationPreferences) => accountApi.saveNotificationPreferences(prefs),
    onSuccess: (saved) => {
      queryClient.setQueryData(KEY, saved);
      setDraft(saved);
      setDone(true);
    },
  });

  const dirty = !!query.data && !!draft && preferencesChanged(query.data, draft);

  function toggle(group: NotificationGroup, value: boolean) {
    setDone(false);
    save.reset();
    setDraft((current) => (current ? { ...current, [group]: value } : current));
  }

  return (
    <SettingsSection
      id="notifications"
      title={t('Settings.notifications.title')}
      description={t('Settings.notifications.intro')}
    >
      {query.isError && <ErrorBox message={t('Settings.notifications.loadFailed')} onRetry={() => query.refetch()} />}
      {query.isPending && <p className="text-muted">{t('Common.loading')}</p>}
      {draft && (
        <form
          className="grid max-w-2xl gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(draft);
          }}
        >
          <p className="text-xs text-muted">{t('Settings.notifications.channels')}</p>
          {CATEGORIES.map((category) => (
            <fieldset key={category.id} className="grid gap-2">
              <legend className="font-semibold">{t(`Settings.notifications.categories.${category.id}`)}</legend>
              {category.groups.map((group) => {
                const id = `notify-${group}`;
                return (
                  <label
                    key={group}
                    htmlFor={id}
                    className="flex items-start gap-3 rounded-lg border border-line p-3 hover:bg-brand-soft/40"
                  >
                    <input
                      id={id}
                      type="checkbox"
                      role="switch"
                      className="mt-1"
                      aria-describedby={`${id}-desc`}
                      checked={draft[group]}
                      onChange={(e) => toggle(group, e.target.checked)}
                    />
                    <span>
                      <span className="block font-medium">{t(`Settings.notifications.groups.${group}.label`)}</span>
                      <span id={`${id}-desc`} className="block text-xs text-muted">
                        {t(`Settings.notifications.groups.${group}.hint`)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
          <p className="text-xs text-muted">{t('Settings.notifications.mandatory')}</p>
          {save.isError && <ErrorBox message={t('Settings.notifications.saveFailed')} />}
          {done && !dirty && <SuccessNote>{t('Settings.notifications.saved')}</SuccessNote>}
          <div>
            <SubmitDisabled busy={save.isPending} disabled={!dirty}>
              {t('Settings.notifications.save')}
            </SubmitDisabled>
          </div>
        </form>
      )}
    </SettingsSection>
  );
}
