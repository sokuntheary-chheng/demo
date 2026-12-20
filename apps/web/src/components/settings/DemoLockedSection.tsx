'use client';

import { useTranslations } from 'next-intl';
import { useAuth } from '../../lib/auth';
import { useSignUpOpen } from '../../lib/queries';
import { AuthLink } from '../auth/AuthModalContext';
import SignOutButton from '../shell/SignOutButton';
import { Badge } from '../ui';
import { SettingsSection, type SettingsSectionId } from './parts';

type LockedId = Extract<SettingsSectionId, 'email' | 'password' | 'security' | 'sessions' | 'delete'>;

function Row({ title, note, badge }: { title: string; note?: string; badge?: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
      {badge && <Badge>{badge}</Badge>}
    </li>
  );
}

/**
 * What a shared demo account sees in place of a settings section it cannot use. Each one says why, shows the
 * state of the account in the same layout as the real section, and points to the way out.
 */
export default function DemoLockedSection({ id }: { id: LockedId }) {
  const t = useTranslations('Settings.demoSections');
  const { state } = useAuth();
  const signUpOpen = useSignUpOpen();
  const email = state.status === 'signedIn' ? state.user.email : '';

  return (
    <SettingsSection id={id} title={t(`${id}.title`)} description={t(`${id}.body`)}>
      <div className="grid max-w-xl gap-3">
        <p>
          <Badge tone="amber">{t('badge')}</Badge>
        </p>

        {id === 'email' && <ul className="grid gap-2"><Row title={t('email.row')} note={email} badge={t('shared')} /></ul>}

        {id === 'password' && (
          <ul className="grid gap-2">
            <Row title={t('password.row')} note={t('password.rowNote')} badge={t('password.rowValue')} />
          </ul>
        )}

        {id === 'security' && (
          <ul className="grid gap-2">
            <Row title={t('security.passwordRow')} note={t('security.passwordNote')} badge={t('security.blocked')} />
            <Row title={t('security.emailRow')} note={email} badge={t('shared')} />
            <Row title={t('security.eraseRow')} note={t('security.eraseNote')} badge={t('security.on')} />
            <Row title={t('security.oneRow')} note={t('security.oneNote')} badge={t('security.on')} />
          </ul>
        )}

        {id === 'sessions' && (
          <>
            <ul className="grid gap-2">
              <Row title={t('sessions.current')} note={t('sessions.currentNote')} badge={t('sessions.now')} />
            </ul>
            <div>
              <SignOutButton compact />
            </div>
          </>
        )}

        {id === 'delete' && <p className="text-sm text-ink-soft">{t('delete.note')}</p>}

        {id === 'password' && (
          <p className="rounded-lg bg-brand-soft p-3 text-sm text-ink-soft">
            {signUpOpen ? (
              <>
                {t('ownAccountOpen')}{' '}
                <AuthLink mode="register" className="font-semibold text-brand-dark hover:underline">
                  {t('ownAccountCta')}
                </AuthLink>
              </>
            ) : (
              t('ownAccountClosed')
            )}
          </p>
        )}
      </div>
    </SettingsSection>
  );
}
