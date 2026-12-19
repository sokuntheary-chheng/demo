'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { WIZARD_STEPS } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import Icon from '../shell/Icon';

const LEGACY_KEY = 'w2o.quickGuideDismissed';
const seenKey = (userId: string) => `w2o.welcomeSeen.${userId}`;

/** A welcome card that opens the first time an account reaches the dashboard. Closing it in any way marks it as seen. */
export default function QuickGuide() {
  const t = useTranslations('Dashboard');
  const { state } = useAuth();
  const userId = state.status === 'signedIn' ? state.user.id : null;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;
    try {
      const seen =
        window.localStorage.getItem(seenKey(userId)) === '1' || window.localStorage.getItem(LEGACY_KEY) === '1';
      setOpen(!seen);
    } catch {
      setOpen(true);
    }
  }, [userId]);

  function finish() {
    setOpen(false);
    if (!userId) return;
    try {
      window.localStorage.setItem(seenKey(userId), '1');
    } catch {
      /* storage can be blocked; the card then shows again next time */
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) finish();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2001] max-h-[90dvh] w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-xl font-bold">{t('welcomeCard.title')}</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-muted">{t('stepsTitle')}</Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={t('dismissGuide')}
              className="rounded-md p-1.5 text-muted hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand"
            >
              <Icon name="close" size={18} />
            </Dialog.Close>
          </div>

          <ol className="mt-5 grid gap-4">
            {(['s1', 's2', 's3'] as const).map((k, i) => (
              <li key={k} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand-dark"
                >
                  {i + 1}
                </span>
                <div>
                  <p className="font-semibold">{t(`steps.${k}.title`)}</p>
                  <p className="text-sm text-muted">{t(`steps.${k}.body`, { total: WIZARD_STEPS })}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex items-center justify-between gap-3">
            <Link
              href="/analyses/new"
              onClick={finish}
              className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
            >
              {t('welcomeCard.start')}
            </Link>
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {t('welcomeCard.skip')}
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
