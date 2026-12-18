'use client';

import { Link } from '../../i18n/navigation';
import Logo from '../brand/Logo';
import LanguageSwitcher from '../LanguageSwitcher';
import ThemeToggle from '../ThemeToggle';
import { useInAuthModal } from './AuthModalContext';
import AuthPanel from './AuthPanel';

export default function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const inModal = useInAuthModal();
  if (inModal) {
    return (
      <AuthPanel title={title} subtitle={subtitle} footer={footer}>
        {children}
      </AuthPanel>
    );
  }
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4">
      <div className="w-full max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <Link href="/">
            <Logo markClassName="h-9 w-auto" textClassName="text-xl" />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          <div className="mt-4 grid gap-3">{children}</div>
        </section>
        {footer && <p className="mt-4 text-center text-muted">{footer}</p>}
      </div>
    </main>
  );
}
