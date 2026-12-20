'use client';

import { useState, type ReactNode } from 'react';
import FeedbackDialog from '../feedback/FeedbackDialog';

/** A button that opens the same feedback dialog as the header's Help & Feedback item. */
export default function FeedbackButton({ className, children }: { className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <FeedbackDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
