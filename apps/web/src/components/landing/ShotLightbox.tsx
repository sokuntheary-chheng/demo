'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import Icon from '../shell/Icon';

/**
 * Lays an invisible button over a screenshot; it opens the original image in a full-screen preview.
 * Escape, a click outside the image and the close button close it. Radix locks the page scroll while it is open
 * and keeps the focus inside. The slide and fade are in globals.css and are switched off for reduced motion.
 */
export default function ShotLightbox({ src, alt, children }: { src: string | null; alt: string; children: ReactNode }) {
  const t = useTranslations('Landing.platform.zoom');
  if (!src) return <>{children}</>;
  return (
    <Dialog.Root>
      <div className="relative">
        {children}
        <Dialog.Trigger asChild>
          <button
            type="button"
            aria-label={t('open', { title: alt })}
            className="absolute inset-0 cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          />
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="w2o-fade w2o-lb-overlay fixed inset-0 z-[2200] bg-[#050f1f]/75 backdrop-blur-[2px]" />
        <Dialog.Close
          aria-label={t('close')}
          className="fixed right-3 top-3 z-[2210] grid h-11 w-11 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Icon name="close" size={20} strokeWidth={2.2} />
        </Dialog.Close>
        <Dialog.Content
          aria-describedby={undefined}
          className="w2o-lb fixed bottom-0 left-0 right-0 top-0 z-[2205] m-auto h-fit w-fit max-w-[96vw] focus:outline-none"
        >
          <Dialog.Title className="sr-only">{alt}</Dialog.Title>
          <Image
            src={src}
            alt={alt}
            width={1600}
            height={1000}
            unoptimized
            className="block h-auto max-h-[90dvh] w-auto max-w-[96vw] rounded-lg bg-surface object-contain shadow-2xl"
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
