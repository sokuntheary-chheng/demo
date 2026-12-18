'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useTranslations } from 'next-intl';
import { useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';

export default function AccountMenu({ collapsed = false }: { collapsed?: boolean }) {
  const t = useTranslations('Shell');
  const router = useRouter();
  const { state, signOut } = useAuth();
  if (state.status !== 'signedIn') return null;
  const { user } = state;
  const initial = user.fullName.trim().charAt(0).toUpperCase() || '?';

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        title={user.email}
        className={`flex w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-lg p-2 text-left hover:bg-canvas ${collapsed ? 'lg:justify-center lg:p-1' : ''}`}
      >
        <span
          aria-hidden
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-200 font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-100"
        >
          {initial}
        </span>
        <span className={`min-w-0 flex-1 overflow-hidden ${collapsed ? 'lg:sr-only' : ''}`}>
          <span className="block truncate font-semibold">{user.fullName}</span>
          <span className="block truncate text-xs text-muted">{user.email}</span>
          <span className="sr-only">{t('accountMenu')}</span>
        </span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={6}
          className="z-[2000] min-w-52 rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          <DropdownMenu.Item
            onSelect={() => router.push('/settings')}
            className="cursor-pointer rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-brand-soft"
          >
            {t('settings')}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={() => router.push('/help')}
            className="cursor-pointer rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-brand-soft"
          >
            {t('help')}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            onSelect={async () => {
              await signOut();
              router.replace('/');
            }}
            className="cursor-pointer rounded-md px-3 py-1.5 font-semibold text-danger outline-none data-[highlighted]:bg-danger-soft"
          >
            {t('logout')}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
