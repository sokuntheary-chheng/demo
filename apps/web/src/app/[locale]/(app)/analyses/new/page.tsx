import { isWishKey } from '@where2open/scoring';
import { setRequestLocale } from 'next-intl/server';
import NewAnalysis from '../../../../../components/wizard/NewAnalysis';

export default async function NewAnalysisPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; wishes?: string }>;
}) {
  const { locale } = await params;
  const { type, wishes } = await searchParams;
  setRequestLocale(locale);
  const ticked = (wishes ?? '').split(',').filter(isWishKey);
  return <NewAnalysis initial={ticked.length > 0 ? { typeId: type ?? '', wishes: [...new Set(ticked)] } : undefined} />;
}
