import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { LogoMark, LogoWordmark } from '../brand/Logo';
import LanguageSwitcher from '../LanguageSwitcher';
import ThemeToggle from '../ThemeToggle';
import AuthMapBackdrop from './AuthMapBackdrop';

/** Full-screen sign-in layout: brand top-left, language top-right, centered card, soft map behind. */
export default function AuthLayout({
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
  const t = useTranslations('Auth.layout');
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-br from-surface via-canvas to-brand-soft">
      <AuthMapBackdrop />
      <header className="relative z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3 sm:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="Where2Open">
          <LogoMark className="h-11 w-auto shrink-0" />
          <LogoWordmark className="text-2xl" />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher withIcon />
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 grid flex-1 place-items-center px-4 py-6">
        <div className="w-full max-w-[440px]">
          <section className="w2o-rise rounded-2xl border border-line bg-surface p-6 shadow-xl shadow-brand/5 sm:p-8">
            <h1 className="text-center text-3xl font-bold text-ink">{title}</h1>
            {subtitle && <p className="mt-2 text-center text-ink-soft">{subtitle}</p>}
            <div className="mt-6 grid gap-4">{children}</div>
          </section>
          {footer && <p className="w2o-rise mt-5 text-center text-ink-soft" style={{ animationDelay: '120ms' }}>{footer}</p>}
        </div>
      </main>

      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 text-sm text-muted sm:px-10">
        <nav aria-label={t('legalLabel')} className="flex items-center gap-3">
          <Link href="/privacy" className="hover:text-brand hover:underline">
            {t('privacy')}
          </Link>
          <span aria-hidden className="h-3.5 w-px bg-line" />
          <Link href="/terms" className="hover:text-brand hover:underline">
            {t('terms')}
          </Link>
        </nav>
        <span>© {new Date().getFullYear()} Where2Open</span>
      </footer>
    </div>
  );
}
