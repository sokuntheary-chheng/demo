'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';

interface Props {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onTrash: () => void;
  onPurge: () => void;
}

/** Asks whether a deleted analysis should go to the Trash or be removed for good. */
export default function DeleteRunDialog({ name, open, onOpenChange, busy, onTrash, onPurge }: Props) {
  const t = useTranslations('Trash.dialog');
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2001] w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-xl">
          <Dialog.Title className="break-words text-lg font-bold">{t('title', { name })}</Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">{t('body')}</Dialog.Description>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {t('cancel')}
            </Dialog.Close>
            <button
              type="button"
              disabled={busy}
              onClick={onPurge}
              className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger hover:bg-danger-soft disabled:opacity-60"
            >
              {t('purge')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onTrash}
              className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {t('trash')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
