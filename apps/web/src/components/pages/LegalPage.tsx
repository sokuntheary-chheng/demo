import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';

const TERMS_SECTIONS = ['service', 'account', 'results', 'use', 'plans', 'changes'] as const;

function Draft({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-amber/30 bg-amber-soft p-3 text-sm font-medium text-amber">{children}</p>
  );
}

function PrivacyBody() {
  const t = useTranslations('Settings.privacy');
  const l = useTranslations('Legal.privacy');
  const kinds = ['account', 'work', 'sessions', 'support'] as const;
  return (
    <>
      <section>
        <h2 className="text-lg font-semibold">{t('collectTitle')}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {kinds.map((k) => (
            <li key={k}>{t(`collect.${k}`)}</li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{t('useTitle')}</h2>
        <p className="mt-2">{t('use')}</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{t('retentionTitle')}</h2>
        <p className="mt-2">{t('retention')}</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{l('trackingTitle')}</h2>
        <p className="mt-2">{t('noTracking')}</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{l('choicesTitle')}</h2>
        <p className="mt-2">{l('choices')}</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{l('contactTitle')}</h2>
        <p className="mt-2 text-muted">{l('tbd')}</p>
      </section>
    </>
  );
}

function TermsBody() {
  const t = useTranslations('Legal.terms');
  return (
    <>
      {TERMS_SECTIONS.map((key, i) => (
        <section key={key}>
          <h2 className="text-lg font-semibold">
            {i + 1}. {t(`${key}.title`)}
          </h2>
          <p className="mt-2">{t(`${key}.body`)}</p>
          <p className="mt-1 text-muted">{t('tbd')}</p>
        </section>
      ))}
    </>
  );
}

export default function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const t = useTranslations('Legal');
  const other = kind === 'privacy' ? 'terms' : 'privacy';
  return (
    <main className="mx-auto max-w-3xl p-6">
      <article className="space-y-5 rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">{t(`${kind}.title`)}</h1>
          <p className="text-muted">{t(`${kind}.intro`)}</p>
        </header>
        <Draft>{t('draftNotice')}</Draft>
        {kind === 'privacy' ? <PrivacyBody /> : <TermsBody />}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          <Link href={`/${other}`} className="font-medium text-brand hover:underline">
            {t(`${other}.title`)}
          </Link>
          <Link href="/login" className="font-medium text-brand hover:underline">
            {t('toLogin')}
          </Link>
        </footer>
      </article>
    </main>
  );
}
