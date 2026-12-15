import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { Badge } from '../ui';

function Plan({ id, features, highlight }: { id: 'free' | 'business'; features: string[]; highlight?: boolean }) {
  const t = useTranslations('Pricing');
  return (
    <section className={`rounded-xl border bg-surface p-5 ${highlight ? 'border-brand shadow-md' : 'border-line'}`}>
      <h2 className="text-xl font-bold">{t(`${id}.name`)}</h2>
      <p className="text-muted">{t(`${id}.tagline`)}</p>
      <ul className="mt-3 grid gap-1">
        {features.map((f) => (
          <li key={f} className="flex gap-2">
            <span aria-hidden className="text-teal">
              ✓
            </span>
            {t(`${id}.${f}`)}
          </li>
        ))}
      </ul>
      <Link
        href={id === 'free' ? '/register' : '/subscription'}
        className={`mt-4 inline-block rounded-lg px-4 py-2 font-semibold ${highlight ? 'bg-brand text-white hover:bg-brand-dark' : 'border border-line hover:bg-brand-soft'}`}
      >
        {t(`${id}.cta`)}
      </Link>
    </section>
  );
}

export default function PricingView() {
  const t = useTranslations('Pricing');
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-6">
      <div>
        <h1 className="text-3xl font-extrabold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
        <div className="mt-2">
          <Badge tone="amber">{t('concept')}</Badge>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Plan id="free" features={['f1', 'f2', 'f3']} />
        <Plan id="business" features={['f1', 'f2', 'f3', 'f4']} highlight />
      </div>
      <p className="rounded-lg border border-dashed border-line bg-surface p-4 text-muted">{t('note')}</p>
    </main>
  );
}
