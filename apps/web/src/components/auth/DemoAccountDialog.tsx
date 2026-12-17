'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import { demoNumber } from '../../lib/demo';
import type { Translate } from '../../lib/format';
import { useDemoAccounts } from '../../lib/queries';
import { ErrorBox } from '../ui';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (account: string) => void;
  picking: string | null;
  error: string | null;
}

/** Lists the shared demo accounts nobody is using. A visitor picks one; the server signs them in without a password. */
export default function DemoAccountDialog({ open, onOpenChange, onPick, picking, error }: Props) {
  const t = useTranslations() as Translate;
  const list = useDemoAccounts(open);
  const accounts = list.data?.accounts ?? [];
  const label = (slot: string) => {
    const n = demoNumber(slot);
    return n ? t('Auth.login.demoAccount', { n }) : slot;
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2100] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2101] max-h-[90dvh] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-surface p-5 shadow-xl">
          <Dialog.Title className="text-lg font-bold">{t('Auth.login.demoTitle')}</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">{t('Auth.login.demoIntro')}</Dialog.Description>

          <div className="mt-4 grid gap-3" aria-live="polite">
            {list.isPending && <p role="status" className="text-muted">{t('Auth.login.demoLoading')}</p>}
            {list.isError && (
              <div className="grid gap-2">
                <ErrorBox message={t('Auth.login.demoLoadFailed')} />
                <button
                  type="button"
                  onClick={() => void list.refetch()}
                  className="justify-self-start rounded-lg border border-line px-3 py-1.5 font-semibold hover:bg-brand-soft"
                >
                  {t('Auth.login.demoRetry')}
                </button>
              </div>
            )}
            {list.isSuccess && accounts.length === 0 && (
              <p role="status" className="rounded-lg bg-brand-soft p-3 text-ink">{t('Auth.login.demoNone')}</p>
            )}
            {list.isSuccess && accounts.length > 0 && (
              <>
                <p className="text-sm text-muted">{t('Auth.login.demoFree', { free: accounts.length, total: list.data.total })}</p>
                <ul className="grid grid-cols-2 gap-2">
                  {accounts.map((slot) => (
                    <li key={slot}>
                      <button
                        type="button"
                        onClick={() => onPick(slot)}
                        disabled={picking !== null}
                        aria-busy={picking === slot}
                        className="w-full rounded-lg border border-brand px-4 py-3 font-semibold text-brand transition-colors hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
                      >
                        {label(slot)}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {error && <ErrorBox message={error} />}
          </div>

          <div className="mt-4 flex justify-end">
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {t('Auth.login.demoClose')}
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
