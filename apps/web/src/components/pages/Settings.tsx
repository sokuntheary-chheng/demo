'use client';

import { useTranslations } from 'next-intl';
import { useAuth } from '../../lib/auth';
import DeleteSection from '../settings/DeleteSection';
import DemoLockedSection from '../settings/DemoLockedSection';
import EmailSection from '../settings/EmailSection';
import NotificationsSection from '../settings/NotificationsSection';
import PasswordSection from '../settings/PasswordSection';
import PreferencesSection from '../settings/PreferencesSection';
import PrivacySection from '../settings/PrivacySection';
import ProfileSection from '../settings/ProfileSection';
import SecuritySection from '../settings/SecuritySection';
import SessionsSection from '../settings/SessionsSection';
import SettingsNav from '../settings/SettingsNav';

export default function Settings() {
  const t = useTranslations('Settings');
  const { state } = useAuth();
  const demo = state.status === 'signedIn' && state.user.isDemo;
  return (
    <div className="mx-auto max-w-5xl px-6 pb-6">
      <header className="pt-6">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('description')}</p>
      </header>
      <div className="lg:mt-5 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-5">
        <SettingsNav />
        <div className="mt-5 grid min-w-0 gap-5 lg:mt-0">
          {demo && (
            <p role="status" className="rounded-lg border border-line bg-surface p-4 text-sm text-ink-soft">
              {t('demoLocked')}
            </p>
          )}
          <ProfileSection />
          {demo ? <DemoLockedSection id="email" /> : <EmailSection />}
          {demo ? <DemoLockedSection id="password" /> : <PasswordSection />}
          {demo ? <DemoLockedSection id="security" /> : <SecuritySection />}
          {demo ? <DemoLockedSection id="sessions" /> : <SessionsSection />}
          <NotificationsSection />
          <PreferencesSection />
          <PrivacySection />
          {demo ? <DemoLockedSection id="delete" /> : <DeleteSection />}
        </div>
      </div>
    </div>
  );
}
