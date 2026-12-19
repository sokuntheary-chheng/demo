'use client';

import * as Tabs from '@radix-ui/react-tabs';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import AuditTab from '../admin/AuditTab';
import JobsTab from '../admin/JobsTab';
import OverviewTab from '../admin/OverviewTab';
import PlansTab from '../admin/PlansTab';
import PricingTab from '../admin/PricingTab';
import SubscriptionsTab from '../admin/SubscriptionsTab';
import SupportTab from '../admin/SupportTab';
import TypesTab from '../admin/TypesTab';
import UpgradesTab from '../admin/UpgradesTab';
import UsersTab from '../admin/UsersTab';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import { ErrorBox } from '../ui';

const TABS = [
  { id: 'overview', Panel: OverviewTab },
  { id: 'users', Panel: UsersTab },
  { id: 'upgrades', Panel: UpgradesTab },
  { id: 'subscriptions', Panel: SubscriptionsTab },
  { id: 'pricing', Panel: PricingTab },
  { id: 'plans', Panel: PlansTab },
  { id: 'types', Panel: TypesTab },
  { id: 'jobs', Panel: JobsTab },
  { id: 'support', Panel: SupportTab },
  { id: 'audit', Panel: AuditTab },
] as const;

export default function Admin() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('overview');

  if (state.status !== 'signedIn') return null;
  if (state.user.role === 'user')
    return (
      <div className="p-6">
        <ErrorBox message={t('Admin.noAccess')} />
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('Admin.title')}</h1>
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as (typeof TABS)[number]['id'])} className="space-y-4">
        <Tabs.List aria-label={t('Admin.tabsLabel')} className="flex flex-wrap gap-1 rounded-xl bg-surface p-1 shadow-sm">
          {TABS.map(({ id }) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className="rounded-lg px-3 py-1.5 font-semibold text-ink-soft hover:bg-brand-soft data-[state=active]:bg-brand data-[state=active]:text-white"
            >
              {t(`Admin.tabs.${id}`)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {TABS.map(({ id, Panel }) => (
          <Tabs.Content key={id} value={id}>
            <Panel />
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </div>
  );
}
