import { setRequestLocale } from 'next-intl/server';
import Trash from '../../../../components/pages/Trash';

export default async function TrashPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Trash />;
}
