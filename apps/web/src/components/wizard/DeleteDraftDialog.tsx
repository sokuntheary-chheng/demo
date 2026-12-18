'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';

export default function DeleteDraftDialog({
  onConfirm,
  busy,
  open,
  onOpenChange,
}: {
  onConfirm: () => void;
  busy: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useTranslations('Wizard.delete');
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open === undefined && (
        <Dialog.Trigger className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger hover:bg-danger-soft">
          {t('trigger')}
        </Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2001] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-xl">
          <Dialog.Title className="text-lg font-bold">{t('title')}</Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">{t('body')}</Dialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {t('keep')}
            </Dialog.Close>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="rounded-lg bg-danger px-4 py-2 font-semibold text-white disabled:opacity-60"
            >
              {t('confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
