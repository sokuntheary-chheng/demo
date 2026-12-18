import { setRequestLocale } from 'next-intl/server';
import Favorites from '../../../../components/pages/Favorites';

export default async function FavoritesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Favorites />;
}
