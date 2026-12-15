import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';

export default function LandingView() {
  const t = useTranslations('Landing');
  return (
    <main>
      <section className="mx-auto max-w-4xl px-6 py-14 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">{t('hero.title')}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">{t('hero.body')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/register" className="rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark">
            {t('hero.cta')}
          </Link>
          <Link
            href="/pricing"
            className="rounded-lg border border-line bg-surface px-6 py-3 font-semibold hover:bg-brand-soft"
          >
            {t('hero.secondary')}
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-10">
        <h2 className="text-2xl font-bold">{t('how.title')}</h2>
        <ol className="mt-3 grid gap-4 md:grid-cols-3">
          {(['s1', 's2', 's3'] as const).map((k, i) => (
            <li key={k} className="rounded-xl border border-line bg-surface p-4">
              <p className="text-sm font-bold text-brand">{i + 1}</p>
              <h3 className="font-semibold">{t(`how.${k}.title`)}</h3>
              <p className="text-muted">{t(`how.${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-14">
        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-bold">{t('trust.title')}</h2>
          <p className="mt-1 text-muted">{t('trust.body')}</p>
        </div>
      </section>

      <footer className="border-t border-line bg-surface px-6 py-4 text-center text-xs text-muted">{t('footer')}</footer>
    </main>
  );
}
