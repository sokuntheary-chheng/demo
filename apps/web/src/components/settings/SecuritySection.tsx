'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import { useDisplay } from '../../lib/use-display';
import { Badge, ErrorBox } from '../ui';
import { SettingsSection } from './parts';

export const SECURITY_ACTIVITY_KEY = ['settings', 'security-activity'];

export default function SecuritySection() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const display = useDisplay();
  const activity = useQuery({ queryKey: SECURITY_ACTIVITY_KEY, queryFn: authApi.securityActivity });

  return (
    <SettingsSection id="security" title={t('Settings.security.title')} description={t('Settings.security.intro')}>
      <ul className="grid max-w-xl gap-2">
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
          <div>
            <p className="font-medium">{t('Settings.security.passwordTitle')}</p>
            <p className="text-xs text-muted">{t('Settings.security.passwordNote')}</p>
          </div>
          <a href="#password" className="font-semibold text-brand-dark hover:underline">
            {t('Settings.security.changePassword')}
          </a>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
          <div>
            <p className="font-medium">{t('Settings.security.emailTitle')}</p>
            <p className="text-xs text-muted">{user?.email}</p>
          </div>
          <Badge tone={user?.emailVerified ? 'teal' : 'amber'}>
            {user?.emailVerified ? t('Settings.email.verified') : t('Settings.email.unverified')}
          </Badge>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
          <div>
            <p className="font-medium">{t('Settings.security.twoFactorTitle')}</p>
            <p className="text-xs text-muted">{t('Settings.security.twoFactorNote')}</p>
          </div>
          <Badge>{t('Settings.security.twoFactorOff')}</Badge>
        </li>
      </ul>

      <h3 className="mt-6 font-semibold">{t('Settings.security.activityTitle')}</h3>
      <p className="text-xs text-muted">{t('Settings.security.activityNote')}</p>
      {activity.isError && <ErrorBox message={t('Settings.security.activityFailed')} onRetry={() => activity.refetch()} />}
      {activity.isPending && <p className="mt-2 text-muted">{t('Common.loading')}</p>}
      {activity.data?.length === 0 && <p className="mt-2 text-muted">{t('Settings.security.activityEmpty')}</p>}
      {!!activity.data?.length && (
        <ul className="mt-2 grid max-w-xl gap-1">
          {activity.data.map((event) => (
            <li key={event.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-line px-3 py-2">
              <span>{t(`Settings.security.events.${event.type}`)}</span>
              <span className="text-xs text-muted">
                {event.ip ? `${event.ip} · ` : ''}
                {display.dateTime(event.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}
