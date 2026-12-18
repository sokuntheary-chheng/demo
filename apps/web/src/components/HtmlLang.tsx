'use client';

import { useEffect } from 'react';

/** The root layout cannot re-render on a client-side locale change, so this keeps <html lang> in step. */
export default function HtmlLang({ locale }: { locale: string }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}
