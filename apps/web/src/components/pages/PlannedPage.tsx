import { useTranslations } from 'next-intl';
import { Badge } from '../ui';

export default function PlannedPage({
  page,
  task,
}: {
  page: 'favorites' | 'reports' | 'notifications' | 'subscription' | 'help';
  task: string;
}) {
  const t = useTranslations('Planned');
  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="mb-2 flex items-center gap-2">
        <h1 className="text-2xl font-bold">{t(`pages.${page}.title`)}</h1>
        <Badge tone="amber">{t('badge', { task })}</Badge>
      </div>
      <p className="text-muted">{t(`pages.${page}.body`)}</p>
      <p className="mt-4 rounded-lg border border-dashed border-line bg-white p-4 text-muted">{t('note')}</p>
    </div>
  );
}
