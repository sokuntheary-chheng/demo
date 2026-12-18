import { useTranslations } from 'next-intl';
import { Badge } from '../ui';

const ITEMS = [
  { key: 'lender', kind: 'concept' },
  { key: 'khmer', kind: 'concept' },
  { key: 'gaps', kind: 'concept' },
  { key: 'corrections', kind: 'concept' },
  { key: 'cities', kind: 'planned' },
  { key: 'payments', kind: 'planned' },
  { key: 'khmerPdf', kind: 'planned' },
] as const;

export default function Roadmap() {
  const t = useTranslations('Roadmap');
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="text-muted">{t('intro')}</p>
      <ul className="grid gap-3">
        {ITEMS.map((item) => (
          <li key={item.key} className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{t(`items.${item.key}.title`)}</h2>
              <Badge tone={item.kind === 'concept' ? 'amber' : 'neutral'}>{t(item.kind)}</Badge>
            </div>
            <p className="mt-1 text-muted">{t(`items.${item.key}.body`)}</p>
          </li>
        ))}
      </ul>
      <p className="rounded-lg border border-dashed border-line bg-surface p-4 text-muted">{t('conceptNote')}</p>
    </div>
  );
}
