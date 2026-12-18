'use client';

import AuthLayout from './AuthLayout';
import AuthPanel from './AuthPanel';
import { useInAuthModal } from './AuthModalContext';

type Props = { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode };

/** The sign-in and register forms render as a popup card on the landing page and as a full page anywhere else. */
export default function AuthFrame(props: Props) {
  return useInAuthModal() ? <AuthPanel {...props} /> : <AuthLayout {...props} />;
}
