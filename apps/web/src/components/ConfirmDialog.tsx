'use client';

import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

interface Props {
  trigger: ReactNode;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  triggerClassName?: string;
}

/** A small "are you sure" dialog. Focus moves into it and back to the button that opened it. */
export default function ConfirmDialog({
  trigger,
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  onConfirm,
  triggerClassName,
}: Props) {
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className={
          triggerClassName ??
          'rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger hover:bg-danger-soft'
        }
      >
        {trigger}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2001] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-xl">
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">{body}</Dialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {cancelLabel}
            </Dialog.Close>
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirm}
                className="rounded-lg bg-danger px-4 py-2 font-semibold text-white disabled:opacity-60"
              >
                {confirmLabel}
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
