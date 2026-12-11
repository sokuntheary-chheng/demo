'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '../i18n/navigation';
import { routing, type Locale } from '../i18n/routing';

export default function LanguageSwitcher() {
  const t = useTranslations('Language');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${t('label')}: ${t(locale)}`}
        className="whitespace-nowrap rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-ink-soft hover:bg-brand-soft"
      >
        {t(locale)}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-[2000] min-w-36 rounded-lg border border-line bg-white p-1 shadow-lg"
        >
          <DropdownMenu.RadioGroup
            value={locale}
            onValueChange={(next) => router.replace(pathname, { locale: next as Locale })}
          >
            {routing.locales.map((l) => (
              <DropdownMenu.RadioItem
                key={l}
                value={l}
                className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-brand-soft data-[state=checked]:font-semibold"
              >
                <span aria-hidden className="w-3 text-brand">
                  {l === locale ? '✓' : ''}
                </span>
                {t(l)}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
