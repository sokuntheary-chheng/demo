'use client';

import { useTranslations } from 'next-intl';
import DeleteSection from '../settings/DeleteSection';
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
  return (
    <div className="mx-auto max-w-5xl p-6">
      <header>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('description')}</p>
      </header>
      <div className="mt-5 grid gap-5 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <SettingsNav />
        <div className="grid min-w-0 gap-5">
          <ProfileSection />
          <EmailSection />
          <PasswordSection />
          <SecuritySection />
          <SessionsSection />
          <NotificationsSection />
          <PreferencesSection />
          <PrivacySection />
          <DeleteSection />
        </div>
      </div>
    </div>
  );
}
