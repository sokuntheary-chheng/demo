'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';

/** The card of the sign-in popup: title, form and the switch link. Used inside AuthDialog only. */
export default function AuthPanel({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useTranslations('Common');
  return (
    <section className="relative rounded-2xl border border-line bg-surface p-6 shadow-2xl shadow-black/25 sm:p-8">
      <Dialog.Close
        aria-label={t('close')}
        className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-brand-soft hover:text-ink"
      >
        <Icon name="close" size={18} />
      </Dialog.Close>
      <Dialog.Title className="px-6 text-center text-2xl font-bold text-ink">{title}</Dialog.Title>
      {subtitle && <Dialog.Description className="mt-2 text-center text-ink-soft">{subtitle}</Dialog.Description>}
      <div className="mt-6 grid gap-4">{children}</div>
      {footer && <p className="mt-5 border-t border-line pt-4 text-center text-ink-soft">{footer}</p>}
    </section>
  );
}
