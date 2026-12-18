'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useRef } from 'react';
import { InAuthModalProvider, useAuthModal } from './AuthModalContext';
import LoginForm from './LoginForm';
import RegisterForm from './RegisterForm';

/** Sign in or create an account in a popup over the blurred landing page. */
export default function AuthDialog() {
  const modal = useAuthModal();
  const content = useRef<HTMLDivElement>(null);
  if (!modal) return null;
  return (
    <Dialog.Root open={modal.mode !== null} onOpenChange={(open) => !open && modal.close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="w2o-fade fixed inset-0 z-[2000] bg-[#0A2A52]/40 backdrop-blur-md" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current?.querySelector('input')?.focus();
          }}
          className="fixed left-1/2 top-1/2 z-[2001] max-h-[94dvh] w-[calc(100vw-1.5rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overflow-x-hidden rounded-2xl p-1 focus:outline-none"
        >
          <InAuthModalProvider value>
            {modal.mode === 'login' && <LoginForm next={modal.next} />}
            {modal.mode === 'register' && <RegisterForm />}
          </InAuthModalProvider>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
