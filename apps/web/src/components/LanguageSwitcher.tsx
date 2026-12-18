'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '../i18n/navigation';
import { routing, type Locale } from '../i18n/routing';

export default function LanguageSwitcher({
  compact = false,
  withIcon = false,
}: {
  compact?: boolean;
  withIcon?: boolean;
}) {
  const t = useTranslations('Language');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={compact ? `${locale.toUpperCase()} - ${t('label')}: ${t(locale)}` : `${t('label')}: ${t(locale)}`}
        className={
          compact
            ? 'whitespace-nowrap rounded-md border border-line px-2 py-0.5 text-xs font-semibold text-ink-soft hover:bg-brand-soft'
            : `whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink-soft hover:bg-brand-soft ${withIcon ? 'inline-flex items-center gap-2' : ''}`
        }
      >
        {withIcon && (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
          </svg>
        )}
        {compact ? locale.toUpperCase() : t(locale)}
        {withIcon && (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-[2000] min-w-36 rounded-lg border border-line bg-surface p-1 shadow-lg"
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
